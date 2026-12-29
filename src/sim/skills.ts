import type { SkillName } from './names.ts';
import { TICK_RATE } from './config.ts';
import { getCooldownRate, getSkillSpeed } from './actorStats.ts';
import { getMaxHealth } from './actorStats.ts';
import { changeSelf, createSelfView } from './buffs.ts';
import { asHeard, isSoForBoth } from './heardBuffs.ts';
import type { SkillArea } from './area.ts';
import type { Content, SkillDef } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { EventOf } from './events.ts';
import { getHeavyTurn, getHeavyTurnTo } from './heavyTurns.ts';
import { getLevel, getOpeningLevel } from './levels.ts';
import { aimActor, getTurnTo, toHeading } from './movement.ts';
import { getSkillChoice, isOpenSlot } from './skillChoice.ts';
import { getAreaNow, getStats, getWeapons, getWeaponsFor, usesBoth, usesWeapons } from './stats.ts';
import { getListedOf, getPressedAs, getVariations } from './skillVariations.ts';
import type { ItemDef } from './items.ts';
import type { WeaponDef } from './weapons.ts';
import { pickWeapons } from './weapons.ts';
import type { WeaponTurn } from './weaponTurns.ts';
import { getTurn } from './weaponTurns.ts';
import type { Actor, ActorInput, SkillSlot, Vec2, World } from './world.ts';
import type { Wielder } from './wornAffixes.ts';

/** A skill in use. */
export interface Action {
    /** Key into `Content.skills`. */
    skill: SkillName;
    /** Ticks since it began. Not always whole, see `Actor.leftover`. */
    elapsed: number;
    /** How far hits have set it back so far, in the same ticks, see `setBacks.ts`. Only the server knows of it. */
    setBack?: number;
    /** The part of the speed of a dash that hits have left it. Only the server knows of it. */
    slowed?: number;
    /** Whether the wind-up is over and it has taken effect. */
    executed: boolean;
    /** The ground position aimed at when it began, or up to now if it still follows the aim. Of a leap, the landing. */
    aim: Vec2;
    /** The ally aimed at, see `ActorInput.ally`. */
    ally?: number;
    /** The opponent it is meant for, see `ActorInput.target`. */
    target?: number;
    /**
     * Which way it carries its user, if that isn't where they face, see `goesSideways`. From 0 up to a
     * full turn.
     */
    heading?: number;
}

/** Whether a skill carries its user along while they go on facing their aim, as when they walk. */
export const goesSideways = ({ carries }: Pick<SkillDef, 'carries'>): boolean =>
    carries?.by === 'return' ||
    carries?.by === 'leap' ||
    (carries?.by === 'dash' && carries.steering !== 'none' && carries.steering.by === 'moving');

/** Whether a skill that may take its user a step ahead does so, by where they aim, see `DashDef.step`. */
const takesStep = (carries: SkillDef['carries'], { aim }: Action, { position }: Actor): boolean =>
    carries?.by === 'dash' &&
    carries.step !== undefined &&
    Math.hypot(aim.x - position.x, aim.y - position.y) >= carries.step.leastAim;

/**
 * What takes the user of a skill along. Of two weapons that strike at once, it is enough that one does, in either hand, and the
 * other strikes on the way.
 */
export const getCarries = (content: Content, actor: Actor, skill: SkillName): SkillDef['carries'] =>
    listHandMoves(content, actor, skill, 0)
        .map((move) => getSkillDef(content, move.skill).carries)
        .find((carries) => carries !== undefined);

/** What carries its user along right now, if anything does. A step has a `heading` only if it is taken. */
export function getCarriesNow(content: Content, actor: Actor): SkillDef['carries'] {
    const { action } = actor;
    if (!action?.executed) return undefined;
    const { windup } = getSkillDef(content, action.skill);
    const carries = getCarries(content, actor, action.skill);
    if (carries?.by !== 'dash' || !carries.step) return carries;
    // By where this tick began, as the last one is seldom a whole one.
    const began = action.elapsed - getSkillSpeed(content, actor, 'heard', action.skill);
    const isOver = began >= (windup + carries.step.seconds) * TICK_RATE - TINY;
    return action.heading === undefined || isOver ? undefined : carries;
}

/** Called when a skill takes effect, with how many ticks late that is. */
export type OnExecute = (action: Readonly<Action>, ticksLate: number) => void;

/** Absorbs floating point error, so that 0.1 seconds is never a hair more than 6 ticks. */
const TINY = 1e-6;
/** How far from where a skill goes an actor that turns slowly may face, and still start it. */
const FACING_SLACK = 0.3;

/** Further away than this, in world units, there is no way back, such as through a portal. */
const RETURN_WITHIN = 15;

/** Whether a skill that brings its user back has somewhere to go. */
function canReturn(content: Content, actor: Actor, skill: SkillName): boolean {
    const { carries } = getSkillDef(content, skill);
    if (carries?.by !== 'return') return true;
    return isSoForBoth(actor, ({ buffs, position }) => {
        const from = buffs[carries.to]?.from;
        return !!from && Math.hypot(from.x - position.x, from.y - position.y) <= RETURN_WITHIN;
    });
}

/** The skill that a player chose for a slot, or else that their class lists for it, which may have variations, see `getSkillIn`. */
export function getListedSkill(
    content: Content,
    actor: Wielder,
    slot: SkillSlot,
): string | undefined {
    if (actor.chosenSkills && isOpenSlot(slot)) return getSkillChoice(content, actor)[slot];
    const def = getActorDef(content, actor);
    return typeof slot === 'number' ? def.skills[slot] : def[slot];
}

/** The skill in a slot, if there is one, see `getVariation`. It may have a follow-up, see `getNextSkill`. */
export function getSkillIn(content: Content, actor: Wielder, slot: SkillSlot): string | undefined {
    const listed = getListedSkill(content, actor, slot);
    return listed === undefined ? undefined : getVariation(content, actor, listed);
}

/**
 * What a skill is with what its user holds: of itself and its variations, the first that fits the main
 * hand, or else the off hand. If none fits, it is the listed one, which can't be used.
 */
export const getVariation = (content: Content, actor: Wielder, listed: SkillName): string =>
    listVariationsInHand(content, actor, listed)[0] ?? listed;

/** What a skill is in either hand, the main hand first, without hands that no variation fits. */
function listVariationsInHand(content: Content, actor: Wielder, listed: SkillName): string[] {
    const variations = getVariations(content, listed);
    if (variations.length === 1) return [listed];
    const weapons = getWeapons(content, actor);
    const hands = weapons.length > 0 ? weapons.map((weapon) => [weapon]) : [[]];
    return hands.flatMap((hand) => findVariation(content, listed, hand) ?? []);
}

/** The first variation of a skill that fits what is in a hand. */
const findVariation = (
    content: Content,
    listed: SkillName,
    hand: readonly (ItemDef & { weapon: WeaponDef })[],
): string | undefined =>
    getVariations(content, listed).find((skill) =>
        pickWeapons(content, hand, getSkillDef(content, skill).needs),
    );

/**
 * The variations of a skill that take turns, as its user holds a weapon for each, such as a sword and a
 * pistol: the main hand's first. Only one if all is done with the same. Spells don't take turns.
 */
export function listVariationsInTurn(
    content: Content,
    actor: Wielder,
    listed: SkillName,
): readonly string[] {
    const inHand = listVariationsInHand(content, actor, listed);
    const takeTurns = getVariations(content, listed).every((skill) => usesWeapons(content, skill));
    return takeTurns && inHand.length > 0 ? inHand : [inHand[0] ?? listed];
}

/** One attack of a skill, and the weapon that it is made with. */
export interface HandAttack {
    skill: SkillName;
    turn: WeaponTurn;
}

/** What each hand does in a skill that uses both at once, the main hand first: each has the variation for its weapon. */
function listHandsAtOnce(content: Content, actor: Wielder, skill: SkillName) {
    const listed = getPressedAs(content, skill);
    const isFollowUp = !getVariations(content, listed).includes(skill);
    return getWeapons(content, actor).flatMap((weapon, turn) => {
        const variation = findVariation(content, listed, [weapon]);
        if (variation === undefined) return [];
        const own = isFollowUp ? getSkillDef(content, variation).followUp?.skill : variation;
        return own === undefined ? [] : [{ skill: own, turn }];
    });
}

/** Every attack that one use of a skill consists of, the main hand's first, see `SkillDef.twoWeapons`. */
export function listHandAttacks(
    content: Content,
    actor: Wielder,
    skill: SkillName,
    turn: number,
): readonly HandAttack[] {
    if (!usesBoth(content, actor, skill)) return [{ skill, turn }];
    if (getSkillDef(content, skill).twoWeapons === 'combined') return [{ skill, turn: 'both' }];
    return listHandsAtOnce(content, actor, skill);
}

/** What the body does for that: the same, except that both hands swing for a single attack of both. */
export const listHandMoves = (
    content: Content,
    actor: Wielder,
    skill: SkillName,
    turn: number,
): readonly { skill: SkillName; turn: number }[] =>
    usesBoth(content, actor, skill) ? listHandsAtOnce(content, actor, skill) : [{ skill, turn }];

/** Which skill something came from that a hand did, while its user was at this one. */
export const getSkillOfHand = (
    content: Content,
    actor: Wielder,
    skill: SkillName,
    hand: WeaponTurn | undefined,
): SkillName =>
    hand === undefined || hand === 'both'
        ? skill
        : (listHandMoves(content, actor, skill, hand).find(({ turn }) => turn === hand)?.skill ??
          skill);

/** Whether its user holds a weapon that a skill can use, or it needs none. */
export const hasWeapon = (content: Content, actor: Wielder, skill: SkillName): boolean =>
    getWeaponsFor(content, actor, skill) !== undefined;

/** Whether a skill is one of its user's dodges, in any variation. */
export function isDodge(content: Content, actor: Wielder, skill: SkillName): boolean {
    const { dodge, otherDodges = [] } = getActorDef(content, actor);
    return [dodge, ...otherDodges].includes(getListedOf(content, skill));
}

/** How often a skill can be used before it cools down, how long each time takes to come back, and see `SkillDef.cooldown`. */
export const getRecharge = ({ cooldown = 0 }: Pick<SkillDef, 'cooldown'>) => ({
    ...{ charges: 1, backOnMiss: 0 },
    ...(typeof cooldown === 'number' ? { seconds: cooldown } : cooldown),
});

/** Ticks until a skill has all its charges back. Its variations share them. */
export const getCooldown = (
    content: Content,
    { cooldowns }: Pick<Actor, 'cooldowns'>,
    skill: SkillName,
): number => cooldowns[getListedOf(content, skill)] ?? 0;

export function setCooldown(content: Content, actor: Actor, skill: SkillName, ticks: number): void {
    actor.cooldowns[getListedOf(content, skill)] = ticks;
}

/** Gives a use that has met nobody the share of its cooldown back that its skill says. */
export function returnCooldown(content: Content, actor: Actor, skill: SkillName): void {
    const { seconds, backOnMiss } = getRecharge(getSkillDef(content, skill));
    if (backOnMiss <= 0) return;
    const left = getCooldown(content, actor, skill) - seconds * backOnMiss * TICK_RATE;
    setCooldown(content, actor, skill, Math.max(0, left));
}

/** The area of a skill as large as it is right now, with the weapon whose turn it is. */
export const getArea = (content: Content, actor: Actor, skill: SkillName): SkillArea =>
    getAreaNow(content, actor, skill, getTurn(actor));

/** The area that a skill had as it was used. */
export function getUsedArea(
    content: Content,
    { skill, reach = 1, wide }: Pick<EventOf<'skill'>, 'skill' | 'reach' | 'wide'>,
): SkillArea {
    const { area } = getSkillDef(content, skill);
    const range = area.range * reach;
    return area.width === undefined
        ? { ...area, range, arc: wide ?? area.arc }
        : { ...area, range, width: wide ?? area.width };
}

/** The level at which the skill in a slot opens, whichever variation is in it. */
export function getSlotLevel(content: Content, actor: Wielder, slot: SkillSlot): number {
    const listed = getListedSkill(content, actor, slot);
    return listed === undefined ? 1 : getOpeningLevel(getActorDef(content, actor), listed);
}

/** Whether an actor has reached that level. */
export const isUnlocked = (
    content: Content,
    actor: Wielder & Pick<Actor, 'experience'>,
    slot: SkillSlot,
): boolean => getLevel(content, actor) >= getSlotLevel(content, actor, slot);

/**
 * What a slot would use right now: the variation for the hand whose turn it is, or its follow-up if that is due. Nothing while
 * the skill is locked, which client and server go by alike.
 */
export function getNextSkill(content: Content, actor: Actor, slot: SkillSlot): string | undefined {
    const listed = getListedSkill(content, actor, slot);
    if (listed === undefined || !isUnlocked(content, actor, slot)) return undefined;
    const inTurn = listVariationsInTurn(content, actor, listed);
    const skill = inTurn[(actor.swings ?? 0) % inTurn.length] ?? listed;
    const due = findDueFollowUp(content, actor, skill);
    const next = due ?? skill;
    if (!usesBoth(content, actor, next)) return next;
    // Both hands do it, so it is no one's turn, and the main hand leads.
    const [first = skill] = inTurn;
    return due === undefined ? first : (findDueFollowUp(content, actor, first) ?? due);
}

/** The follow-up of a skill, if it is due and its user can use it. */
function findDueFollowUp(content: Content, actor: Actor, skill: SkillName): string | undefined {
    const { followUp } = getSkillDef(content, skill);
    if (!followUp) return undefined;
    const isDue =
        isSoForBoth(actor, ({ buffs }) => (buffs[followUp.buff]?.stacks ?? 0) >= followUp.stacks) &&
        canReturn(content, actor, followUp.skill) &&
        hasWeapon(content, actor, followUp.skill);
    return isDue ? followUp.skill : undefined;
}

/**
 * Whether the skill in a slot, or else its follow-up, is the one in use, in any variation, as its user
 * may have changed weapons since it began.
 */
export function isInUse(content: Content, actor: Actor, slot: SkillSlot): boolean {
    const { action } = actor;
    const listed = getListedSkill(content, actor, slot);
    if (!action || listed === undefined) return false;
    return getVariations(content, listed).some(
        (skill) =>
            action.skill === skill || action.skill === getSkillDef(content, skill).followUp?.skill,
    );
}

/**
 * How many more times a skill can be used right now. Its cooldown counts until all charges are back,
 * so one number is enough. `tolerance` is in ticks.
 */
export function getCharges(
    content: Content,
    actor: Actor,
    skill: SkillName,
    tolerance = TINY,
): number {
    const { charges, seconds } = getRecharge(getSkillDef(content, skill));
    const left = getCooldown(content, actor, skill) - tolerance;
    return left <= 0 ? charges : Math.max(0, charges - Math.ceil(left / (seconds * TICK_RATE)));
}

/** Whether a skill has cooled down. */
export const isReady = (content: Content, actor: Actor, skill: SkillName): boolean =>
    getCharges(content, actor, skill) > 0;

/** Whether a skill's user has what it takes, such as the weapon, whatever its cooldown. */
export function hasNeeds(content: Content, actor: Actor, skill: SkillName): boolean {
    const def = getSkillDef(content, skill);
    if (!hasWeapon(content, actor, skill)) return false;
    return isSoForBoth(actor, (one) => def.canUse?.(createSelfView(content, one)) ?? true);
}

/** What someone without input goes by: the first of their skills that they have what it takes for, ready or not. */
export function getMainSkill(content: Content, actor: Actor): SkillName | undefined {
    const { skills } = getActorDef(content, actor);
    return skills.find((name) => hasNeeds(content, actor, name)) ?? skills[0];
}

/** How close a skill's user is to having what it takes, from 0 to 1. */
export function getReadiness(content: Content, actor: Actor, skill: SkillName): number {
    const def = getSkillDef(content, skill);
    if (!def.getReadiness || !hasWeapon(content, actor, skill))
        return hasNeeds(content, actor, skill) ? 1 : 0;
    return def.getReadiness(createSelfView(content, actor));
}

/** Whether now is a good moment for a skill, whatever its cooldown. */
export function isWorthUsing(content: Content, actor: Actor, skill: SkillName): boolean {
    const def = getSkillDef(content, skill);
    if (!def.shines || !hasWeapon(content, actor, skill)) return false;
    const healthLeft = actor.health / getMaxHealth(content, actor);
    return def.shines({ ...createSelfView(content, actor), healthLeft });
}

/** Whether a skill whose time is up goes on, because its user holds on to it and can pay for it. */
function isSustained(
    content: Content,
    actor: Actor,
    { channel }: SkillDef,
    { ticksOver, pace }: { ticksOver: number; pace: number },
    slot: SkillSlot | undefined,
): boolean {
    if (!channel || slot === undefined || !isInUse(content, actor, slot)) return false;
    if (actor.action && !hasWeapon(content, actor, actor.action.skill)) return false;
    /** How often it has paid by then: once as soon as it goes on, and then for all the time that passed. */
    const countPayments = (ticks: number) =>
        ticks < -TINY ? 0 : 1 + Math.floor((ticks + TINY) / (channel.every * TICK_RATE));
    const due = countPayments(ticksOver) - countPayments(ticksOver - pace);
    for (let paid = 0; paid < due; paid++)
        if (!changeSelf(content, actor, (self) => channel.pay(self))) return false;
    return true;
}

/** Counts down by one tick, or more for someone faster, and leaves out what is ready. */
function coolDown(content: Content, actor: Actor): void {
    const cooling = Object.entries(actor.cooldowns);
    if (cooling.length === 0) return;
    const rate = getCooldownRate(content, actor, 'heard');
    const dodgeRate = rate + Math.max(0, getStats(content, asHeard(actor)).dodgeRecovery);
    actor.cooldowns = Object.fromEntries(
        cooling
            .map(
                ([skill, ticks]) =>
                    [skill, ticks - (isDodge(content, actor, skill) ? dodgeRate : rate)] as const,
            )
            .filter(([, ticks]) => ticks > TINY),
    );
}

/** How far the current wind-up has come, from 0 to 1. Undefined when not winding up. */
export function getWindupProgress(actor: Actor, content: Content): number | undefined {
    if (!actor.action) return undefined;
    const { windup } = getSkillDef(content, actor.action.skill);
    const progress = actor.action.elapsed / (windup * TICK_RATE);
    return progress < 1 ? progress : undefined;
}

/** How far the rest of a skill has come since it took effect, from 0 to 1. */
export function getRecoveryProgress(actor: Actor, content: Content): number | undefined {
    if (!actor.action?.executed) return undefined;
    const { windup, recovery } = getSkillDef(content, actor.action.skill);
    const progress = (actor.action.elapsed / TICK_RATE - windup) / recovery;
    return Math.min(1, Math.max(0, progress));
}

/** Whether attacks miss this actor right now. */
export function isDodging(content: Content, { action }: Actor): boolean {
    if (!action?.executed) return false;
    const { windup, dodges = 0 } = getSkillDef(content, action.skill);
    return dodges > 0 && action.elapsed <= (windup + dodges) * TICK_RATE + TINY;
}

/** Starts a skill, if the actor can use it now. */
function startSkill(content: Content, actor: Actor, skill: SkillName, input: ActorInput): void {
    if (!isReady(content, actor, skill) || !hasNeeds(content, actor, skill)) return;
    const def = getSkillDef(content, skill);
    const { interrupts, aimBy, hitsAllAround, carries } = def;
    const place = carries?.by === 'return' ? asHeard(actor).buffs[carries.to]?.from : undefined;
    if (!canReturn(content, actor, skill)) return;
    if (actor.action && (!interrupts || actor.action.skill === skill)) return;
    const { position } = actor;
    const { move } = input;
    const isMoving = move.x !== 0 || move.y !== 0;
    const goesAhead = aimBy === 'movement' && isMoving;
    const aim = goesAhead
        ? { x: position.x + move.x, y: position.y + move.y }
        : { ...(place ?? input.aim) };
    const isAimed = !goesAhead && !place;
    const user = getActorDef(content, actor);
    const heavy = getHeavyTurn(user);
    const isSlow = user.turnSpeed !== undefined;
    const isFacing = heavy
        ? getHeavyTurnTo(actor, aim, heavy) <= heavy.strikesWithin
        : !isSlow || getTurnTo(actor, aim) <= FACING_SLACK;
    if (!hitsAllAround && !isFacing) return;
    const isSideways = goesSideways(def);
    if (!heavy && (!isSlow || !hitsAllAround)) aimActor(actor, isSideways ? input.aim : aim);
    const [x, y] = [aim.x - position.x, aim.y - position.y];
    // Aiming at one's own feet has no direction, so it goes where they face.
    const heading = Math.hypot(x, y) > 0.01 ? Math.atan2(y, x) : actor.facing;
    actor.action = {
        ...{ skill, elapsed: actor.leftover, executed: false, aim },
        ...(isAimed && input.ally !== undefined && { ally: input.ally }),
        ...(isAimed && input.target !== undefined && { target: input.target }),
        ...(isSideways && { heading: toHeading(heading) }),
    };
}

/**
 * Starts the requested skill if the actor can use it, and advances the one in use. Skills take effect
 * on a tick, but the fraction by which they are late counts towards the next one. That way, every
 * bit of extra attack speed makes a difference.
 */
export function updateAction(
    content: Content,
    actor: Actor,
    input: ActorInput | undefined,
    onExecute: OnExecute,
): void {
    coolDown(content, actor);
    if (input?.skill !== undefined) {
        const skill = getNextSkill(content, actor, input.skill);
        if (skill !== undefined) startSkill(content, actor, skill, input);
    }
    actor.leftover = 0;
    const { action } = actor;
    if (!action) return;
    // Its weapon was put away before it took effect.
    if (!action.executed && !hasWeapon(content, actor, action.skill)) {
        actor.action = null;
        return;
    }

    const def = getSkillDef(content, action.skill);
    const windup = def.windup * TICK_RATE;
    const end = windup + def.recovery * TICK_RATE;
    const pace = getSkillSpeed(content, actor, 'heard', action.skill);
    action.elapsed += pace;
    const ticksOver = action.elapsed - end;
    const isOver = ticksOver >= -TINY;
    if (isOver && !isSustained(content, actor, def, { ticksOver, pace }, input?.skill)) {
        actor.action = null;
        actor.leftover = def.channel ? 0 : Math.min(1, Math.max(0, ticksOver));
    }
    if (!action.executed && action.elapsed >= windup - TINY) {
        action.executed = true;
        if (takesStep(getCarries(content, actor, action.skill), action, actor))
            action.heading = toHeading(actor.facing);
        actor.luck = (actor.luck + 1) | 0;
        if (actor.inventory && usesWeapons(content, action.skill))
            // With both at once, each has had a turn, so that the next one is whose it would have been.
            actor.swings = (actor.swings ?? 0) + (usesBoth(content, actor, action.skill) ? 2 : 1);
        const ticksLate = Math.max(0, action.elapsed - windup) / pace;
        const { seconds } = getRecharge(def);
        if (seconds > 0) {
            // Only a full set of charges starts to come back now. Otherwise one already does.
            const before = getCooldown(content, actor, action.skill);
            const now = seconds * TICK_RATE;
            const left = before > 0 ? before + now : now - ticksLate;
            setCooldown(content, actor, action.skill, left);
        }
        if (actor.inventory && isDodge(content, actor, action.skill)) actor.sinceDodge = 0;
        onExecute(action, ticksLate);
        // Afterwards, so that its code still sees what it uses up.
        if (def.changeSelf) changeSelf(content, actor, (self) => def.changeSelf?.(self));
    }
}

/** Stops a skill that can't take being disturbed. */
export function interrupt(content: Content, actor: Actor): void {
    const { action } = actor;
    if (action && !action.executed && getSkillDef(content, action.skill).interruptible) {
        actor.action = null;
    }
}

/** Living actors on the same team, the actor too. */
export function findAllies(world: World, content: Content, actor: Actor): Actor[] {
    const { team } = getActorDef(content, actor);
    return world.actors.filter(
        (other) => other.health > 0 && getActorDef(content, other).team === team,
    );
}

/** Living actors on another team. */
export function findOpponents(world: World, content: Content, actor: Actor): Actor[] {
    const { team } = getActorDef(content, actor);
    return world.actors.filter(
        (other) => other.health > 0 && getActorDef(content, other).team !== team,
    );
}
