import type { ActorKind, BuffName, SkillName, TieName } from './names.ts';
import type { Area } from './area.ts';
import type { ShotWay } from './area.ts';
import { getWide, spreadFan, touches } from './area.ts';
import { getDamageDealt, getMaxHealth, getRadius, getSkillSpeed, isStunned } from './actorStats.ts';
import { getAttackStrength } from './attackStrength.ts';
import { copyBuff, giveBuff, isHeld, releaseActor, takeBuff, getKeptBuildUp } from './buffs.ts';
import type { Combat, Hit, Swing } from './combat.ts';
import { TICK_RATE, toTicks } from './config.ts';
import type { Content, SkillValues } from './content.ts';
import { getBuffDef, getSkillDef } from './content.ts';
import { findNextBeat } from './beat.ts';
import type { EventOf, SimEvent, Wedge } from './events.ts';
import { hashToFloat } from './rng.ts';
import { getTargetState } from './affixes.ts';
import { countHealing, countMendings } from './healing.ts';
import { getCriticalChance, getCriticalDamage } from './statPoints.ts';
import type { DamageMix, DamageType, Stats } from './stats.ts';
import {
    getAfterDodgeStats,
    getAgainstStats,
    getHealingShare,
    getIncrease,
    getMainHealing,
    getNextHit,
    getFanNow,
    getAreaNow,
    getAreaOfEffectNow,
    getWidening,
    getSkillMix,
    getSkillValues,
    getStats,
    getWeaponAt,
    getWeapons,
    usesWeapons,
} from './stats.ts';
import type { Action, HandAttack } from './skills.ts';
import {
    findAllies,
    getCooldown,
    getRecharge,
    isDodge,
    listHandAttacks,
    returnCooldown,
    setCooldown,
} from './skills.ts';
import type { WeaponDef } from './weapons.ts';
import type { WeaponTurn } from './weaponTurns.ts';
import { getTurn } from './weaponTurns.ts';
import type { TieEnd, TieInUse } from './ties.ts';
import { distanceToLine, getClosestPart, getTouchPart } from './ties.ts';
import type { Actor, Traits, Vec2, World } from './world.ts';

/**
 * What a skill is about to hit everyone it finds with, for the alignment that heals. Skills only ever see
 * opponents: the engine finds the allies in the same place by itself and heals them, and tells nobody, so
 * nothing that a skill does to those it finds can reach an ally. Without any such alignment, it changes
 * nothing.
 */
export type HitsWith = {
    /** What it deals to one of them, or to one who stands there. */
    damage: number | ((at: Readonly<Vec2>) => number);
    /** As for `damage`. */
    buildUp?: number;
    /** Goes by something the user's client can't know, as for `damage`. */
    unforeseen?: true;
} & (
    | {
          /** A swing or a charge, which touches everyone there. Never the user. */
          by: 'body';
          /** Those it has met, each of whom it heals only once. It adds to them. */
          met?: Set<number>;
      }
    | {
          /**
           * Something that flies, or that picks one target. Aimed at an ally, it ignores opponents up to
           * that ally, whom it heals, and without `pierces` it ends there. Aimed at anything else, it
           * passes allies by.
           */
          by: 'projectile';
          pierces: boolean;
      }
);

/**
 * What skill code in content can see and do. Skills may only await what this returns. Anything
 * else would continue at an unpredictable moment, so using the context after that throws.
 *
 * Walls and whatever is tall stop attacks, which skills needn't think of: nobody is found or hit behind one, and
 * a place behind one becomes the last one before it, see `getEnd`.
 */
export interface SkillContext<Values extends SkillValues = SkillValues> {
    readonly user: Readonly<Actor>;
    /** How many stacks of each buff the user had when the skill took effect, before using them up. */
    readonly stacks: Readonly<Record<BuffName, number>>;
    /** The skill's numbers, see `SkillDef.values`. */
    readonly values: Values;
    /** The ground position aimed at, see `SkillDef.followsAim`. Can be any distance away. */
    readonly aim: Readonly<Vec2>;
    /** How far the skill's area reaches, with its user's weapon. */
    readonly range: number;
    /**
     * Whom this use has hit, as far as the skill has noted it here itself, for what comes once for each enemy. Two
     * weapons at once share it.
     */
    readonly met: Set<number>;
    /** What it is made with, or the weapon of the main hand if that is both at once. Undefined for bare hands. */
    readonly weapon: Readonly<WeaponDef> | undefined;
    /** Which side of its user it is on: 1 for the right hand and -1 for the left, if both attack at once, and else 0. */
    readonly side: -1 | 0 | 1;
    /** The way of each of its shots, from left to right: only one, unless it has a `fanBy`. */
    readonly shots: readonly ShotWay[];
    /**
     * Where something ends that flies straight to a place from where the skill was used: there, or just before
     * the first wall on its way. The very same object if nothing is in the way. Whatever goes on for a while
     * after it lands asks this, and the rest is taken care of.
     */
    getEnd(place: Vec2): Vec2;
    /**
     * The same for something of this radius that rolls there along the ground, which water stops as well, and anything
     * low that is solid.
     */
    getRollEnd(place: Vec2, radius: number, from?: Vec2): Vec2;
    /**
     * Opponents the skill's area may be touching. Players decide for themselves whether it did, so
     * only the result of `damage` is certain. Say what it `hits` them with, if it does.
     */
    targets(hits?: HitsWith): Actor[];
    /**
     * Lands if the target touches the skill's area, where it was when the skill took effect. With
     * `direct` it always lands, such as for a curse or a chain. Await it only if you need the result.
     * `buildUp` is how much more of its statuses the hit builds up, see `Attack.buildUp`.
     * `shots` is how many it stands for that landed as one, if several did.
     * `unforeseen` is for hits that depend on something the user's client can't know, such as their
     * ties. It then waits for the server to show them.
     */
    damage(
        target: Actor,
        amount: number,
        options?: { direct?: boolean; buildUp?: number; shots?: number; unforeseen?: boolean },
    ): PromiseLike<Hit>;
    /**
     * Damages every opponent touching a circle, or a circle around an actor, and heals every ally there,
     * the user too, by what of their damage does that. Everyone sees it. Here
     * and in `telegraph`, `variant` picks one of `SkillVfx.variants`. `buildUp` is as in `damage`.
     * With `slice`, only those in that part of the circle. `spares` is someone whom it leaves alone, such as whoever a shot that bursts has hit already.
     */
    explode(
        center: Vec2 | Actor,
        radius: number,
        amount: number,
        options?: { variant?: string; buildUp?: number; spares?: Actor; slice?: Wedge },
    ): PromiseLike<(Hit & { target: Actor })[]>;
    heal(target: Actor, amount: number): void;
    /** Adds an actor, who is awake right away and gets what its user passes on, see `BuffDef.passesOn`. */
    summon(kind: ActorKind, position: Vec2, traits?: Traits): void;
    /** From 0 to 1. Goes by what client and server agree on. */
    random(): number;
    /** Takes the user from the rift to the town. They can return to the same spot. */
    goHome(): void;
    /**
     * Warns that something is about to happen in a circle, and continues when it should. Given an
     * actor, the warning moves along with it. With `from`, something flies there from that point. With `replaces`, it takes
     * the place of everything that this use of the skill has warned of before.
     */
    telegraph(
        center: Vec2 | Actor,
        radius: number,
        seconds: number,
        options?: { from?: Vec2; variant?: string; slice?: Wedge; replaces?: boolean },
    ): Promise<void>;
    /** Whether something that flies has reached the ally it was aimed at, see `HitsWith`. */
    hasReachedAlly(): boolean;
    /** Everyone on the user's team who touches a circle, also the user. The closest to its middle come first. */
    friends(point: Vec2, radius: number): Actor[];
    /**
     * Opponents touching a circle, where the user saw them. The closest come first. With `from`, those
     * that the circle touched anywhere on its way from there, in the order that it met them. Whatever
     * hits on its way says where it last looked, so that it skips nobody, however fast it is. Say what
     * it `hits` them with, if it does.
     */
    opponents(point: Vec2, radius: number, options?: { from?: Vec2; hits?: HitsWith }): Actor[];
    /** Looks like an explosion, but does nothing. */
    show(center: Vec2, radius: number, options?: { variant?: string; unforeseen?: boolean }): void;
    /**
     * Gives someone a buff, or another stack of it. `healing` is given back over the time it lasts,
     * on top of what is still to come. `thorns` answer every hit of theirs while they have it.
     * `harm` is health that it takes in all, on top of any others that they have.
     */
    give(
        target: Actor,
        buff: BuffName,
        options?: { stacks?: number; healing?: number; thorns?: number; harm?: number },
    ): void;
    /**
     * Passes a buff on with everything that it carries, such as the harm it still does and for whom, see
     * `copyBuff`. The other then has it as bad as this one, and no worse than that. Use it rather than `give`
     * with the same stacks, which would only look like it.
     */
    copyBuff(from: Actor, to: Actor, buff: BuffName): void;
    takeFrom(target: Actor, buff: BuffName): void;
    /** Whether a buff is a condition, see `BuffDef.condition`. */
    readonly isCondition: (buff: BuffName) => boolean;
    /** Whether a buff is there only for as long as a tie is, so that it can't be passed on. */
    readonly isFromTie: (buff: BuffName) => boolean;
    /** Whether whoever has a buff can't do anything, see `BuffDef.stuns`. */
    readonly isStun: (buff: BuffName) => boolean;
    /** The most health someone can have. */
    maxHealthOf(target: Actor): number;
    /** How far someone reaches from their middle. */
    radiusOf(target: Actor): number;
    /** Whether a buff holds them in place, see `BuffDef.holds`. */
    isHeld(target: Actor): boolean;
    /** Takes away every buff that holds them in place. */
    release(target: Actor): void;
    /**
     * Pushes someone by this much. It interrupts what they were about to do, unless told not to. If
     * they are heavy, they move half as far and go on, but it wears down their stamina. Returns
     * whether it swept them off their feet. In 0 seconds or less, they move all the way at once.
     */
    push(target: Actor, by: Vec2, seconds: number, options?: { interrupts?: boolean }): boolean;
    /** Pulls someone towards a point, and lets go just before it. Otherwise the same as `push`. */
    drag(target: Actor, to: Vec2, seconds: number): void;
    /**
     * Ties two ends together, each someone or a spot on the ground, see `TieDef`. Someone who has
     * none left lets go of their oldest one for it.
     */
    tie(kind: TieName, from: Actor | Vec2, to: Actor | Vec2): void;
    /** Everything the user has tied, the oldest first. Nothing on clients. */
    ties(): TieInUse[];
    /** Lets go of one. With `snaps`, it is seen to cut its way home, which is up to the skill. */
    untie(tie: TieInUse, options?: { snaps?: boolean }): void;
    /**
     * Puts an entity down that has a `treat`, for whoever gets there first. It takes the place of the last one of
     * that kind which the user has laid.
     */
    lay(kind: string, position: Vec2): void;
    /**
     * Damages everyone the user has run into since the last time, or since the skill took effect, each of them once
     * in all, in a lane as wide as this. For skills that carry their user, over and over on their way. With `picksUp`,
     * the first one it lands on is taken along until the dash ends, or until they dodge.
     */
    runOver(width: number, amount: number, options?: { picksUp?: boolean }): void;
    /** Whom the user has picked up, first, and whoever rides on them. */
    passengers(): Actor[];
    /** Lets go of a passenger, who lands this far away. */
    putDown(passenger: Actor, by: Vec2): void;
    /** Whether something has taken the dash out of the user's hands: they can do nothing, or were pushed. */
    hasLostControl(): boolean;
    /** Whether the user is still in the middle of this use of the skill. */
    isInUse(): boolean;
    /**
     * How squarely the user has run into something solid during this use's dash, from 0 for not at
     * all to 1 for head-on. Still known after the use has ended.
     */
    getImpact(): number;
    /** Ends this use of the skill early, if it goes on. Its cooldown starts over. */
    endUse(): void;
    /** Continues after this many seconds. Never continues if the user dies first. */
    wait(seconds: number): Promise<void>;
    /**
     * Continues with the next group of so many beats, see `beat.ts`: always a later one, even if one begins right now.
     */
    waitForBeat(group?: number): Promise<void>;
    /**
     * Waits for the next of several attacks that one long use consists of: as much sooner as the user is faster
     * with this skill, but never within one tick. It comes from where the user is by then, and is a swing of its own.
     */
    waitForNextAttack(seconds: number): Promise<void>;
}

/** What the attacks of one use share, which are several with two weapons at once, see `listHandAttacks`. */
interface Use {
    /** The user's, as of this use. */
    luck: number;
    /** See `SkillContext.met`. */
    met: Set<number>;
    /** Whether it has hit or healed anyone, whatever the skill notes. */
    hasReached: boolean;
}

/** One attack of a skill, from taking effect until its code has finished. */
interface Ability {
    use: Use;
    id: number;
    skill: SkillName;
    user: Actor;
    /** The exact time its code has reached, in ticks. Waiting counts from here. */
    now: number;
    outlivesUser: boolean;
    cancelled: boolean;
    /** That of its use. The other hand's attack has one of its own, so that they don't roll alike. */
    luck: number;
    /** Where it comes from, if not from its user: what goes off on someone else. */
    from?: Vec2;
    /** Which of the user's weapons it is made with. */
    turn: WeaponTurn;
    side: SkillContext['side'];
    /** How often it has attacked each target so far. */
    attacks: Map<number, number>;
    /** What its hits have in common. */
    swing: Swing;
    /** How many random numbers it has used. */
    rolls: number;
    /** Set when its user used it after a dodge, see `AffixDef.afterDodge`. */
    afterDodge?: UsedAfterDodge;
    /**
     * Its user used it, rather than a buff that cast it. Only then do its hits get what a single
     * hit can, see `land`.
     */
    used: boolean;
    /** The part that it deals and heals, see `BuffDef.castsOnDeath`. */
    share: number;
}

/** A use of a skill after a dodge. */
interface UsedAfterDodge {
    /** Its user's turns since the dodge, when it took effect. Both client and server count them. */
    turns: number;
    /** Its `now` then. */
    from: number;
}

/** What skill code can do to the world, apart from combat. */
interface Doors {
    goHome: (user: Actor) => void;
    summon: (kind: ActorKind, position: Vec2, traits?: Traits) => void;
    ties: {
        of(user: Actor): TieInUse[];
        tie(user: Actor, kind: TieName, from: TieEnd, to: TieEnd): void;
        untie(user: Actor, id: number, snaps?: boolean): void;
    };
    /** See `treats.ts`. */
    lay: (user: Actor, kind: string, position: Vec2) => void;
    /** See `carrying.ts`. */
    carrying: {
        canPickUp(user: Actor, target: Actor): boolean;
        pickUp(user: Actor, target: Actor): void;
        passengersOf(user: Actor): Actor[];
        putDown(target: Actor, by: Vec2): void;
    };
}

interface Waiting {
    ability: Ability;
    at: number;
    resume: () => void;
}

const TINY = 1e-6;
/** How close to its goal someone is dragged, in world units. */
const DRAG_GAP = 0.6;
/** How far round a corner something may still be placed, such as on someone who sticks out from behind it. */
const PLACE_REACH = 0.5;

/** Which of someone's two weapons an attack is made with, for whoever hears of it. Undefined if that is no question. */
const getHand = (
    content: Content,
    user: Actor,
    skill: SkillName,
    turn: WeaponTurn,
): WeaponTurn | undefined => {
    if (!usesWeapons(content, skill) || getWeapons(content, user).length < 2) return undefined;
    return turn === 'both' ? turn : turn % 2;
};

/** A cancelled ability awaits this, and so never continues. */
const never = <T>() => new Promise<T>(() => {});

/**
 * Runs skill code. The engine owns every promise that code can await, so it decides when and in
 * which order abilities continue, and whether they do at all.
 */
export function createAbilities(
    content: Content,
    world: World,
    combat: Combat,
    emit: (event: SimEvent) => void,
    { goHome, summon, ties, lay, carrying }: Doors,
    onError: (error: unknown) => void,
    /**
     * Must resolve only after all code that can continue has done so. Leave it out to merely predict
     * abilities, where exact order doesn't matter.
     */
    settle?: () => Promise<unknown>,
) {
    /** Those whose own code isn't done. */
    const running = new Set<Ability>();
    let waiting: Waiting[] = [];
    /** Also those that have left something behind which still waits. */
    const listUnfinished = () => new Set([...running, ...waiting.map(({ ability }) => ability)]);
    /**
     * What everyone has last used themselves. Whether they are still at it goes by this and not by their
     * `action`, which is another object every tick where a client foresees its own skills.
     */
    const lastUses = new WeakMap<Actor, Use>();
    /** Skills set off by something else than their user, for as soon as it is safe to run them. */
    let queued: {
        user: Actor;
        skill: SkillName;
        buffs: Actor['buffs'];
        share: number;
        at?: Vec2 | undefined;
        from?: Vec2 | undefined;
    }[] = [];
    let nextId = 1;
    /** The only use whose code may be running. */
    let active: Use | undefined;

    const createContext = (
        ability: Ability,
        skillArea: Area,
        shots: readonly ShotWay[],
        aim: Vec2,
        buffs: Actor['buffs'],
        /** What the weapon rolled. */
        roll: number,
        types: DamageMix,
        /** The ally that it is aimed at, if what it does heals them. */
        aimedAt: Actor | undefined,
        /** For the events of what it sets off. */
        withStrength: Pick<EventOf<'explosion'>, 'strength'>,
    ): SkillContext => {
        const { user, skill } = ability;
        const unforeseen = !ability.used && ({ unforeseen: true } as const);
        const hand = getHand(content, user, skill, ability.turn);
        const byHand = hand !== undefined && { hand };

        /** False if the ability was cancelled while its code was still running. */
        const mayAct = () => {
            if (settle && active !== ability.use) {
                throw new Error(
                    'A skill used its context after awaiting something from outside it',
                );
            }
            return !ability.cancelled;
        };

        /**
         * Depends only on what client and server agree on, so that both get the same result. Rolled
         * as the attack is made, and compared with its precision as it lands.
         */
        const rollCritical = (target: number): number => {
            const count = ability.attacks.get(target) ?? 0;
            ability.attacks.set(target, count + 1);
            return hashToFloat(ability.luck, target, count);
        };

        const stats = getStats(content, user);
        const increase = getIncrease(content, user, stats, types);
        /** Of every circle that it asks for. */
        const widening = getWidening({
            areaOfEffect: getAreaOfEffectNow(content, { ...user, buffs }, skill, ability.turn),
        });

        /**
         * What a dodge adds to a hit that lands soon enough after it. That is counted in the user's
         * turns until the skill took effect, and in the skill's time after.
         */
        const addAfterDodge = (to: Stats): Stats => {
            const { afterDodge } = ability;
            if (!afterDodge) return to;
            const { turns, from } = afterDodge;
            const seconds = (turns + ability.now - from) / TICK_RATE;
            return getAfterDodgeStats(content, user, to, seconds) ?? to;
        };

        /**
         * What only this hit gets, decided as it lands: what it gets after a dodge, what affixes add
         * against the target as it is then, and what buffs give the next hit. Whether it is critical
         * is decided after them, so that their precision and ferocity count. Skills that buffs cast
         * get none of them, and use none up.
         */
        const land = (target: Actor, roll: number) => () => {
            let hit = stats;
            if (ability.used) {
                hit = addAfterDodge(hit);
                const state = () => getTargetState(content, target);
                hit = getAgainstStats(content, user, hit, state) ?? hit;
            }
            const next = ability.used
                ? getNextHit(content, user, (buff) => takeBuff(user, buff))
                : undefined;
            const critical = roll < getCriticalChance(content, user, hit);
            const strength = critical ? 1 + getCriticalDamage(content, user, hit) : 1;
            const more =
                hit === stats || increase <= 0
                    ? 1
                    : getIncrease(content, user, hit, types) / increase;
            const dealt = getDamageDealt(content, user, skill) * strength;
            const added = Object.entries(next ?? {}) as [DamageType, number][];
            return {
                factor: more * strength,
                critical,
                added: Object.fromEntries(
                    added.map(([type, amount]) => [
                        type,
                        amount * getIncrease(content, user, hit, { [type]: 1 }) * dealt,
                    ]),
                ),
            };
        };

        const { attack: attackKind, knockback = 1 } = getSkillDef(content, skill);
        const attack = (
            target: Actor,
            baseAmount: number,
            area?: Area,
            buildUp?: number,
            isUnforeseen = false,
            picksUp = false,
            shots = 1,
        ) =>
            new Promise<Hit>((resolve) => {
                const note = (hit: Hit) => {
                    if (hit.landed) ability.use.hasReached = true;
                    resolve(hit);
                };
                const dealt = getDamageDealt(content, user, skill) * ability.share;
                const amount = baseAmount * increase * dealt;
                const result = combat.attack(
                    {
                        source: user.id,
                        target,
                        amount,
                        types,
                        ...((isUnforeseen || !ability.used) && { unforeseen: true as const }),
                        ...(ability.used && { swing: ability.swing }),
                        ...byHand,
                        ...(area && { area }),
                        ...(picksUp && { picksUp: true as const }),
                        ...(shots > 1 && { shots }),
                        ...(attackKind && { attack: attackKind }),
                        ...(knockback !== 1 && { knockback }),
                        ...(buildUp !== undefined && { buildUp }),
                        boost: land(target, rollCritical(target.id)),
                    },
                    (hit) => waiting.push({ ability, at: world.tick, resume: () => note(hit) }),
                );
                if (result) note(result);
            });

        const mends = getHealingShare(types) > 0;
        /** Whether it has reached the ally it is aimed at. */
        let hasReached = false;

        /** Heals an ally with a hit that would have dealt this much, instead of hitting them. */
        const mend = (
            ally: Actor,
            baseAmount: number,
            { buildUp, unforeseen: isUnforeseen }: Pick<HitsWith, 'buildUp' | 'unforeseen'> = {},
        ) => {
            // Something that only finds its way there, and does the rest afterwards.
            if (baseAmount <= 0) return;
            ability.use.hasReached = true;
            // With what a dodge adds, as for a hit. What only counts against someone hit has no part in it.
            const hit = ability.used ? addAfterDodge(stats) : stats;
            const critical = rollCritical(ally.id) < getCriticalChance(content, user, hit);
            const strength = critical ? 1 + getCriticalDamage(content, user, hit) : 1;
            const dealt = getDamageDealt(content, user, skill) * ability.share * strength;
            const amount = baseAmount * getIncrease(content, user, hit, types) * dealt;
            combat.mend(ally, countMendings(content, user, amount, types), {
                source: user.id,
                critical,
                ...(buildUp !== undefined && { buildUp }),
                ...((isUnforeseen || !ability.used) && { unforeseen: true as const }),
            });
        };

        /**
         * Heals the allies that a hit meets, and returns which of these opponents it still hits.
         * `whenMet` says how far on its way it touches someone, if it does.
         */
        const meetAllies = (
            opponents: Actor[],
            hits: HitsWith | undefined,
            whenMet: (one: Actor) => number | undefined,
        ): Actor[] => {
            if (!hits || !mends) return opponents;
            const { damage } = hits;
            const reach = (ally: Actor) => {
                const at = { ...combat.positionOf(ally, user.id) };
                mend(ally, typeof damage === 'number' ? damage : damage(at), hits);
            };
            if (hits.by === 'body') {
                for (const ally of findAllies(world, content, user)) {
                    if (ally.id === user.id || hits.met?.has(ally.id)) continue;
                    if (whenMet(ally) === undefined) continue;
                    hits.met?.add(ally.id);
                    reach(ally);
                }
                return opponents;
            }
            if (!aimedAt) return opponents;
            if (hasReached) return hits.pierces ? opponents : [];
            // They may be gone by now, also from the game.
            const isThere = aimedAt.health > 0 && world.actors.includes(aimedAt);
            const met = isThere ? whenMet(aimedAt) : undefined;
            if (met === undefined) return [];
            hasReached = true;
            reach(aimedAt);
            return hits.pierces ? opponents.filter((one) => (whenMet(one) ?? met) >= met) : [];
        };

        /** Where the skill comes from, as walls go. One that carries its user goes round corners with them. */
        const getOrigin = (): Vec2 =>
            ability.from ??
            (getSkillDef(content, skill).carries ? user.position : skillArea.position);
        const getEnd = (place: Vec2): Vec2 => combat.findStop(getOrigin(), place);
        /** Where something is that the skill puts there: not behind a wall, but before it. */
        const placeAt = (place: Vec2): Vec2 =>
            !combat.isWalled(place) && combat.hasSight(getOrigin(), place, PLACE_REACH)
                ? place
                : getEnd(place);

        /** Where `runOver` was last called. */
        let ranTo: Vec2 = { ...skillArea.position };
        /**
         * What it knows about those it asked: from where on to ask again, or nothing while the answer is still on
         * its way. Those it has met aren't asked again.
         */
        const asked = new Map<number, Vec2 | 'waiting' | 'met'>();

        const isInUse = () =>
            mayAct() && user.action?.executed === true && lastUses.get(user) === ability.use;

        const wait = (seconds: number) =>
            new Promise<void>((resume) => {
                // At least until the next tick, so that a loop which waits for something goes along with time.
                const at = ability.now + Math.max(1, seconds * TICK_RATE);
                waiting.push({ ability, at, resume });
            });

        return {
            user,
            stacks: Object.fromEntries(
                Object.entries(buffs).map(([name, buff]) => [name, buff.stacks]),
            ),
            values: getSkillValues(content, user, skill, roll, ability.turn),
            met: ability.use.met,
            weapon: getWeaponAt(content, user, skill, ability.turn),
            side: ability.side,
            aim,
            range: skillArea.range,
            shots,
            getEnd,
            getRollEnd: (place, radius, from = getOrigin()) =>
                combat.findRollEnd(from, place, radius),
            targets(hits) {
                if (!mayAct()) return [];
                const { position } = skillArea;
                return meetAllies(combat.targetsIn(user, skillArea), hits, (one) => {
                    if (!combat.isReached(skillArea, one, user.id)) return undefined;
                    const at = combat.positionOf(one, user.id);
                    return Math.hypot(at.x - position.x, at.y - position.y);
                });
            },
            hasReachedAlly: () => hasReached,
            friends(point, usual) {
                if (!mayAct()) return [];
                const radius = usual * widening;
                const area = { position: point, facing: 0, range: radius, arc: Math.PI * 2 };
                const measure = ({ position }: Actor) =>
                    Math.hypot(position.x - point.x, position.y - point.y);
                return findAllies(world, content, user)
                    .filter((actor) => touches(area, actor.position, getRadius(content, actor)))
                    .sort((a, b) => measure(a) - measure(b));
            },
            opponents(aimedPoint, usual, { from: cameFrom, hits } = {}) {
                if (!mayAct()) return [];
                const point = cameFrom ? aimedPoint : placeAt(aimedPoint);
                const from = cameFrom ?? point;
                const radius = usual * widening;
                const [x, y] = [point.x - from.x, point.y - from.y];
                const middle = { x: from.x + x / 2, y: from.y + y / 2 };
                // Around the whole way, of which only a band counts.
                const range = Math.hypot(x, y) / 2 + radius;
                const area = { position: middle, facing: 0, range, arc: Math.PI * 2 };
                const whenMet = (one: Actor) => {
                    const at = combat.positionOf(one, user.id);
                    const near = radius + getRadius(content, one);
                    if (distanceToLine(at, from, point) > near) return undefined;
                    const met = getTouchPart(at, from, point, near);
                    // As it touches them, or else as it is closest. A wall that stops it before that saves them.
                    const isMet = [met, getClosestPart(at, from, point)].some((part) => {
                        const there = { x: from.x + x * part, y: from.y + y * part };
                        const isStopped = cameFrom && getEnd(there) !== there;
                        return !isStopped && combat.sees(there, one, user.id);
                    });
                    return isMet ? met : undefined;
                };
                const found = combat
                    .touchedBy(user, area)
                    .flatMap((target) => {
                        const met = whenMet(target);
                        if (met === undefined) return [];
                        const at = combat.positionOf(target, user.id);
                        const distance = Math.hypot(at.x - from.x, at.y - from.y);
                        return [{ target, met, distance }];
                    })
                    .sort((a, b) => a.met - b.met || a.distance - b.distance)
                    .map(({ target }) => target);
                return meetAllies(found, hits, whenMet);
            },
            show(center, usual, { variant, unforeseen: isUnforeseen = false } = {}) {
                if (!mayAct()) return;
                const radius = usual * widening;
                const { id, kind } = user;
                const part = variant !== undefined && { variant };
                const position = { ...center };
                emit({
                    ...{ type: 'explosion', source: id, kind, skill, position, radius },
                    ...part,
                    ...withStrength,
                    ...((isUnforeseen || !ability.used) && { unforeseen: true as const }),
                    ...byHand,
                });
            },
            damage(
                target,
                amount,
                { direct = false, buildUp, shots, unforeseen: isUnforeseen } = {},
            ) {
                if (!mayAct()) return never();
                return attack(
                    target,
                    amount,
                    direct ? undefined : skillArea,
                    buildUp,
                    isUnforeseen,
                    false,
                    shots,
                );
            },
            explode(center, usual, amount, { variant, buildUp, spares, slice } = {}) {
                if (!mayAct()) return never();
                const radius = usual * widening;
                const { id, kind } = user;
                const isActor = 'id' in center;
                const placed = isActor ? center.position : placeAt(center);
                emit({
                    type: 'explosion',
                    source: id,
                    kind,
                    skill,
                    ...(variant !== undefined && { variant }),
                    ...unforeseen,
                    ...byHand,
                    ...withStrength,
                    position: { ...placed },
                    radius,
                    ...(slice && { slice }),
                });
                const position = { ...(isActor ? combat.positionOf(center, id) : placed) };
                const { facing, arc } = slice ?? { facing: 0, arc: Math.PI * 2 };
                const area = { position, facing, range: radius, arc };
                const targets = combat.targetsIn(user, area).filter((one) => one !== spares);
                if (mends)
                    for (const ally of findAllies(world, content, user))
                        if (combat.isReached(area, ally, id))
                            mend(ally, amount, { ...(buildUp !== undefined && { buildUp }) });
                return Promise.all(
                    targets.map((target) =>
                        attack(target, amount, area, buildUp).then((hit) => ({ ...hit, target })),
                    ),
                );
            },
            heal(target, amount) {
                if (mayAct())
                    combat.heal(target, countHealing(content, user, amount * ability.share));
            },
            goHome() {
                if (mayAct()) goHome(user);
            },
            summon(kind, position, traits) {
                if (!mayAct()) return;
                const inherited = Object.entries(buffs).flatMap(([name, { stacks }]) =>
                    getBuffDef(content, name).passesOn ? [[name, stacks] as const] : [],
                );
                summon(kind, position, {
                    ...{ pen: user.pen, ...traits },
                    buffs: { ...Object.fromEntries(inherited), ...traits?.buffs },
                });
            },
            random: () => hashToFloat(ability.luck, user.id, -1, ability.rolls++),
            telegraph(center, usual, seconds, { from, variant, slice, replaces } = {}) {
                if (!mayAct()) return never();
                const radius = usual * widening;
                const followed = 'id' in center ? center : undefined;
                emit({
                    type: 'telegraph',
                    source: user.id,
                    kind: user.kind,
                    skill,
                    ability: ability.id,
                    position: { ...(followed ? followed.position : placeAt(center as Vec2)) },
                    ...(followed && { follow: followed.id }),
                    ...(from && { from: { ...from } }),
                    ...(variant !== undefined && { variant }),
                    ...(slice && { slice }),
                    ...(replaces && { replaces }),
                    ...byHand,
                    radius,
                    seconds,
                });
                return wait(seconds);
            },
            give(target, buff, { stacks, healing, thorns, harm } = {}) {
                if (!mayAct() || target.health <= 0) return;
                giveBuff(content, target, buff, user.id, {
                    stacks,
                    thorns,
                    harm,
                    kept: getKeptBuildUp(content, user),
                    ...(healing !== undefined && {
                        healing: countHealing(content, user, healing),
                    }),
                });
            },
            copyBuff(from, to, buff) {
                if (mayAct() && to.health > 0) copyBuff(content, from, to, buff);
            },
            takeFrom(target, buff) {
                if (mayAct()) takeBuff(target, buff);
            },
            isCondition: (buff) => getBuffDef(content, buff).condition === true,
            isFromTie: (buff) =>
                Object.values(content.ties ?? {}).some(({ gives }) => gives === buff),
            isStun: (buff) => getBuffDef(content, buff).stuns === true,
            maxHealthOf: (target) => getMaxHealth(content, target),
            radiusOf: (target) => getRadius(content, target),
            isHeld: (target) => isHeld(content, target),
            release(target) {
                if (mayAct()) releaseActor(content, target);
            },
            push: (target, by, seconds, { interrupts } = {}) =>
                mayAct() &&
                combat.push(
                    target,
                    { x: by.x * knockback, y: by.y * knockback },
                    seconds,
                    interrupts,
                ),
            drag(target, to, seconds) {
                if (!mayAct()) return;
                const [x, y] = [to.x - target.position.x, to.y - target.position.y];
                const distance = Math.hypot(x, y);
                if (distance <= DRAG_GAP) return;
                const part = (distance - DRAG_GAP) / distance;
                combat.push(target, { x: x * part, y: y * part }, seconds);
            },
            tie(kind, from, to) {
                const toEnd = (end: Actor | Vec2): TieEnd => {
                    if ('id' in end) return { actor: end.id };
                    const { x, y } = placeAt(end);
                    return { spot: { x, y } };
                };
                if (mayAct()) ties.tie(user, kind, toEnd(from), toEnd(to));
            },
            ties: () => (mayAct() ? ties.of(user) : []),
            untie({ id }, { snaps = false } = {}) {
                if (mayAct()) ties.untie(user, id, snaps);
            },
            lay(kind, position) {
                if (mayAct()) lay(user, kind, position);
            },
            runOver(width, amount, { picksUp = false } = {}) {
                if (!mayAct()) return;
                const to = { ...user.position };
                const from = ranTo;
                ranTo = to;
                const getLane = (start: Vec2): Area => ({
                    ...{ position: start, facing: user.facing, width },
                    // As far as its front has got.
                    range: Math.hypot(to.x - start.x, to.y - start.y) + getRadius(content, user),
                });
                const near = new Set(combat.targetsIn(user, getLane(from)));
                for (const target of world.actors) {
                    const last = asked.get(target.id);
                    if (last === 'waiting' || last === 'met') continue;
                    if (last) asked.set(target.id, to);
                    // Whoever answered late is asked about all of the way since.
                    if (!near.has(target)) continue;
                    asked.set(target.id, 'waiting');
                    const takes = picksUp && carrying.canPickUp(user, target);
                    void attack(
                        target,
                        amount,
                        getLane(last ?? from),
                        undefined,
                        false,
                        takes,
                    ).then((hit) => {
                        // Whoever evaded it is past it as well.
                        asked.set(target.id, hit.landed || hit.evaded ? 'met' : to);
                        if (hit.landed && takes) carrying.pickUp(user, target);
                    });
                }
            },
            passengers: () => (mayAct() ? carrying.passengersOf(user) : []),
            putDown(passenger, by) {
                if (mayAct()) carrying.putDown(passenger, by);
            },
            hasLostControl: () => user.drag !== undefined || isStunned(content, user),
            isInUse,
            getImpact: () => (user.impact?.luck === ability.use.luck ? user.impact.share : 0),
            endUse() {
                if (!isInUse()) return;
                user.action = null;
                // Charges that were spent before are still on their way back.
                const { seconds } = getRecharge(getSkillDef(content, skill));
                const left = Math.max(getCooldown(content, user, skill), toTicks(seconds));
                if (left > 0) setCooldown(content, user, skill, left);
            },
            waitForBeat: (group) =>
                wait((findNextBeat(ability.now, group) - ability.now) / TICK_RATE),
            wait: (seconds) => (mayAct() ? wait(seconds) : never()),
            async waitForNextAttack(seconds) {
                const sooner = seconds / getSkillSpeed(content, user, skill);
                await (mayAct() ? wait(Math.max(1 / TICK_RATE, sooner)) : never());
                skillArea.position = { ...user.position };
                skillArea.facing = user.facing;
                hasReached = false;
                ability.swing = { hasHit: false };
            },
        };
    };

    /** Lets the active ability run until it waits or finishes. */
    const finishTurn = async () => {
        if (!active) return;
        await settle?.();
        active = undefined;
    };

    /** Everything that decides how a use turns out. */
    interface Cause extends Pick<Actor, 'luck' | 'buffs'> {
        turn: number;
        ticksLate: number;
        /** See `Ability`. */
        used: boolean;
        share?: number;
        from?: Vec2 | undefined;
    }

    /** Gets one of the attacks of a use ready, and returns what begins it. */
    const prepare = (
        user: Actor,
        action: Pick<Action, 'aim' | 'ally' | 'heading'>,
        { skill, turn }: HandAttack,
        { buffs, ticksLate, used, share = 1, from }: Cause,
        shared: Pick<Ability, 'use' | 'swing' | 'luck' | 'side'>,
    ) => {
        const { aim, ally, heading } = action;
        const def = getSkillDef(content, skill);
        const { area, outlivesUser = false } = def;
        const { id, kind, position, facing } = user;
        const before = { ...user, buffs };
        const now = getAreaNow(content, before, skill, turn);
        const reach = now.range / area.range;
        const wide = getWide(now);
        const usual = getFanNow(content, before, skill, turn);
        const fan = usual?.bunch
            ? { ...usual, bunch: { ...usual.bunch, luck: hashToFloat(shared.luck, -4) } }
            : usual;
        // The weapon rolls once for each attack.
        const roll = hashToFloat(shared.luck, -2);
        const types = getSkillMix(content, user, skill, turn, roll);
        const isAimed = ally !== undefined && ally !== id && getHealingShare(types) > 0;
        const aimedAt = isAimed
            ? findAllies(world, content, user).find((one) => one.id === ally)
            : undefined;
        const hand = getHand(content, user, skill, turn);
        // So much is enough to look at.
        const strength =
            Math.round(getAttackStrength(content, user, skill, turn) * share * 100) / 100;
        const withStrength = strength === 1 ? {} : { strength };
        emit({
            ...{ type: 'skill', actor: id, kind, skill, position: { ...position } },
            // Seen where it goes.
            facing: heading ?? facing,
            ...(reach !== 1 && { reach }),
            ...(wide !== getWide(area) && { wide }),
            ...(fan && { fan }),
            ...(aimedAt && { healsWith: getMainHealing(types) }),
            ...(hand !== undefined && { hand }),
            ...withStrength,
        });

        const ability: Ability = {
            ...shared,
            id: nextId++,
            skill,
            user,
            now: world.tick - ticksLate,
            outlivesUser,
            cancelled: false,
            turn,
            attacks: new Map(),
            rolls: 0,
            used,
            share,
            ...(from && { from }),
        };
        if (used && !isDodge(content, user, skill) && user.sinceDodge !== undefined)
            ability.afterDodge = { turns: user.sinceDodge, from: ability.now };
        const placed = { ...now, position: { ...position }, facing };
        const shots = fan ? spreadFan(facing, fan) : [{ heading: facing, aside: 0 }];
        const ctx = createContext(
            ...([ability, placed, shots, { ...aim }, buffs, roll, types, aimedAt] as const),
            withStrength,
        );
        running.add(ability);
        const run = async () => {
            await def.execute(ctx);
        };
        return () =>
            run()
                .catch(onError)
                .finally(() => running.delete(ability));
    };

    const begin = (
        user: Actor,
        action: Pick<Action, 'skill' | 'aim' | 'ally' | 'heading'>,
        cause: Cause,
    ) => {
        const { luck } = cause;
        const use: Use = { luck, met: new Set(), hasReached: false };
        // An item that does something once for each swing does it once for both.
        const swing: Swing = { hasHit: false };
        const attacks = listHandAttacks(content, user, action.skill, cause.turn);
        // All of them, before any changes what the others start from.
        const runs = attacks.map((attack, hand) =>
            prepare(user, action, attack, cause, {
                ...{ use, swing },
                luck: hand === 0 ? luck : Math.floor(hashToFloat(luck, -3, hand) * 2 ** 31),
                side: attacks.length === 1 ? 0 : hand === 0 ? 1 : -1,
            }),
        );
        if (cause.used) lastUses.set(user, use);
        active = use;
        const ends = runs.map((run) => run());
        // Never if one of them is cancelled, as that code doesn't end.
        void Promise.all(ends).then(() => {
            if (cause.used && !use.hasReached) returnCooldown(content, user, action.skill);
        });
    };

    return {
        /**
         * Runs a skill up to its first await. Call `finishTurn` before anything else runs.
         */
        start(user: Actor, action: Readonly<Action>, ticksLate: number): void {
            const { luck, buffs } = user;
            const turn = getTurn(user, action);
            begin(user, action, { luck, turn, buffs, ticksLate, used: true });
        },

        /**
         * Uses a skill on top of what its user is doing, the next time that abilities continue. Safe
         * to call at any moment, also in the middle of another ability. It deals and heals this share,
         * and is aimed at its user unless told where. `from` is where it comes from, if not from them.
         */
        cast(
            user: Actor,
            skill: SkillName,
            buffs: Actor['buffs'],
            { share = 1, at, from }: { share?: number; at?: Vec2; from?: Vec2 } = {},
        ): void {
            queued.push({ user, skill, buffs, share, at, from });
        },

        finishTurn,

        /** Continues every ability whose time has come, one by one. */
        async resume(): Promise<void> {
            const isDue = ({ at }: Waiting) => at <= world.tick + TINY;
            const due = waiting.filter(isDue);
            waiting = waiting.filter((one) => !isDue(one));
            due.sort((a, b) => a.at - b.at);
            for (const { ability, at, resume } of due) {
                if (ability.cancelled) continue;
                ability.now = Math.min(at, world.tick);
                active = ability.use;
                resume();
                await finishTurn();
            }
            // What one sets off may set off more.
            for (let count = 0; queued.length > 0; count++) {
                const next = queued.shift()!;
                const { user, skill, buffs, share, at, from } = next;
                // Their own luck is for the skills that clients predict, which these aren't. Several in one tick
                // each roll for themselves.
                const aim = { ...(at ?? user.position) };
                const { tick } = world;
                const cast = {
                    luck: Math.floor(hashToFloat(tick, count) * 2 ** 31),
                    turn: tick,
                    buffs,
                    ticksLate: 0,
                    used: false,
                    share,
                    from,
                };
                begin(user, { skill, aim }, cast);
                await finishTurn();
            }
        },

        /**
         * Ends every skill that carries its user, who is suddenly somewhere else. It would otherwise go on
         * as if they had run all the way there, also in its last moments, when they do something else already.
         */
        stopCarrying(user: Actor): void {
            for (const ability of listUnfinished()) {
                if (ability.user.id !== user.id || !ability.used) continue;
                if (!getSkillDef(content, ability.skill).carries) continue;
                ability.cancelled = true;
                running.delete(ability);
                emit({ type: 'cancel', source: user.id, ability: ability.id });
            }
            // Some are over as soon as they begin, such as a leap, and only their user is still on the way.
            const { action } = user;
            if (action?.executed && getSkillDef(content, action.skill).carries) user.action = null;
            waiting = waiting.filter(({ ability }) => !ability.cancelled);
        },

        /** Ends every skill of these, and what they have left behind, even if it outlives them. */
        stopAll(isMeant: (user: Actor) => boolean): void {
            for (const ability of listUnfinished()) {
                if (!isMeant(ability.user)) continue;
                ability.cancelled = true;
                running.delete(ability);
                emit({ type: 'cancel', source: ability.user.id, ability: ability.id });
            }
            waiting = waiting.filter(({ ability }) => !ability.cancelled);
            queued = queued.filter(({ user }) => !isMeant(user));
        },

        /** Stops what a dead or departed actor was doing. */
        cancel(user: number): void {
            for (const ability of listUnfinished()) {
                if (ability.user.id !== user || ability.outlivesUser) continue;
                ability.cancelled = true;
                running.delete(ability);
                emit({ type: 'cancel', source: user, ability: ability.id });
            }
            waiting = waiting.filter(({ ability }) => !ability.cancelled);
            queued = queued.filter(
                (one) => one.user.id !== user || getSkillDef(content, one.skill).outlivesUser,
            );
        },
    };
}
