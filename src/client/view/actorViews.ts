import { getBarrierScale, getSettledBarrier } from '../../sim/defences.ts';
import type { Inventory } from '../../sim/inventory.ts';
import type { BodyDef } from '../../sim/items.ts';
import { getItemDef } from '../../sim/items.ts';
import { getMaxHealth, getSize, getSkillSpeed } from '../../sim/actorStats.ts';
import { TICK_RATE, toTicks } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef, getBuffDef, getSkillDef } from '../../sim/content.ts';
import {
    getCarries,
    getCarriesNow,
    getRecoveryProgress,
    getWindupProgress,
    listHandMoves,
} from '../../sim/skills.ts';
import { getHeldInTurn } from '../../sim/stats.ts';
import { getTurn } from '../../sim/weaponTurns.ts';
import type { SkillName } from '../../sim/names.ts';
import type { Pose, PoseByWeapon } from '../../sim/vfx.ts';
import { ALL_MOVES } from '../../sim/vfx.ts';
import type { WeaponDef } from '../../sim/weapons.ts';
import type { Ground } from '../../sim/ground.ts';
import { listWornAffixes } from '../../sim/wornAffixes.ts';
import type { Actor } from '../../sim/world.ts';
import { createBarGhosts } from '../barGhosts.ts';
import { getBuffMeter, getClaimedHealth } from '../buffMeters.ts';
import type { ActorModel, ActorView, DressView, WornView } from '../render/renderer.ts';
import { EFFECT_FLIGHTS } from '../render/renderer.ts';
import type { ActorsById } from './actorsById.ts';
import { findAim } from './aims.ts';
import { getHop } from './hops.ts';
import { createLeftovers } from './leftovers.ts';
import type { RecentHits } from './recentHits.ts';
import type { Holds } from './holds.ts';
import type { Recoils } from './recoils.ts';
import type { Meeting } from './bladeDrag.ts';
import { dragBlade, dragThrough } from './bladeDrag.ts';
import { getWeight, hitFeel, WEIGHT } from '../hitFeel.ts';
import { getMarkStrength, getSkillVfx } from './skillVfx.ts';
import type { Strike } from './strikes.ts';

/** How high someone flies, and how fast they come down if something ends it early. */
const LIFT = { height: 2.2, jolt: 0.45, fallPerSecond: 9 };

/** How high above the ground someone is taken along by whoever picked them up. */
const CARRIED_LIFT = 0.6;

const MOVES: ReadonlySet<string> = new Set(ALL_MOVES);

/** For actors that don't have their own. */
/** Every enemy has a bar of this colour, as those of classes are for players. What sets one apart, such as a modifier, tints it. */
const ENEMY_BAR = 0xe5493f;
const PLAIN_MODEL: ActorModel = { name: 'capsule', color: 0xffffff, height: 1.8 };

/**
 * What to draw of what someone wears, and in which slot. What fills several counts for the first one of
 * the body, whichever it was put in.
 */
function getWornModels(
    content: Content,
    body: BodyDef | undefined,
    { worn }: Pick<Inventory, 'worn'>,
): WornView[] {
    // Whoever is only dressed as someone has no body to go by.
    const slots = body?.slots.map(({ name }) => name) ?? Object.keys(worn);
    return Object.entries(worn).flatMap(([slot, { id, kind }]) => {
        const { wornModel } = getItemDef(content, kind);
        const isFirst = slots.find((other) => worn[other]?.id === id) === slot;
        return wornModel && isFirst ? [{ ...wornModel, slot }] : [];
    });
}

/** The bodies: where everyone is, and what can be seen of their health, skills and buffs. */
export function createActorViews(
    content: Content,
    hits: RecentHits,
    recoils: Pick<Recoils, 'update' | 'forgetMissing'>,
    /** Ends whoever is thrown at walls. Leave it out where there are none. */
    findStop?: Ground['findStop'],
    holds?: Holds,
) {
    const drags = createDrags(content);
    const healthGhosts = createBarGhosts();
    const lifts = createLifts(content);
    const leftovers = createLeftovers(content, hits, findStop, holds);

    const describeActor = (actor: Actor, actors: ActorsById, time: number): ActorView => {
        const { id, kind, position, facing } = actor;
        const { radius, model = PLAIN_MODEL, body, team } = getActorDef(content, actor);
        const health = actor.health / getMaxHealth(content, actor);
        const hasBarrier = (actor.barrier ?? 0) > 0 || getSettledBarrier(content, actor) > 0;
        const barrier = (actor.barrier ?? 0) / getBarrierScale(content, actor);
        const pose = drags.slow(actor, actors, getPose(content, actor, actors), time);
        const held = holds?.viewOf(id, time);
        const recoil = joinRecoil(recoils.update(id, time), held);
        const lift =
            lifts.update(actor, time) +
            getHop(content, actor, time) +
            (actor.carriedBy === undefined ? 0 : CARRIED_LIFT);
        const size = getSize(content, actor);
        const tint = getTint(content, actor);
        const glow = getGlow(content, actor);
        const coats = getCoats(content, actor);
        const meter = getBuffMeter(content, actor);
        const claimed = getClaimedHealth(content, actor);
        const still =
            // What they are about to do has to be seen in time.
            (held?.isStill && !actor.action) ||
            Object.keys(actor.buffs).some((buff) => getBuffDef(content, buff).vfx?.stills);
        const ghost = getGhost(content, actor);
        const dress = getDress(content, actor);
        const state = getBodyState(content, actor);
        const worn = actor.inventory ? getWornModels(content, body, actor.inventory) : [];
        const light = listWornAffixes(content, actor).find(({ def }) => def.vfx?.light)?.def.vfx
            ?.light;
        return {
            id,
            kind,
            radius,
            model,
            position,
            facing,
            health,
            healthGhost: healthGhosts.of(id) ?? health,
            ...(hasBarrier && { barrier: Math.min(1, barrier) }),
            ...(meter && { meter }),
            ...(claimed > 0 && { claimed }),
            flash: hits.flashOf(id, time),
            ...(pose && { pose }),
            ...(recoil && { recoil }),
            ...(lift > 0 && { lift }),
            ...(actor.ridesOn !== undefined && { ridesOn: actor.ridesOn }),
            ...(size !== 1 && { size }),
            ...(tint !== undefined && { tint }),
            ...(team === 'monsters' && { barColor: ENEMY_BAR }),
            ...(glow && { glow }),
            ...(coats && { coats }),
            ...(still && { still }),
            ...(ghost !== undefined && { ghost }),
            ...(worn.length > 0 && { worn }),
            ...(light && { light }),
            ...(dress !== undefined && { dress }),
            ...(state && { state }),
        };
    };

    return {
        /** A weapon meets a body, as of the next view. */
        meet: (strike: Strike, time: number): void => drags.meet(strike, time),

        view(actors: ActorsById, time: number): ActorView[] {
            const all = [...actors.values()];
            const healths = all.map((actor) => {
                const maxHealth = getMaxHealth(content, actor);
                return { id: actor.id, value: actor.health / maxHealth, full: maxHealth };
            });
            healthGhosts.update(healths, time);
            lifts.forgetMissing(actors);
            recoils.forgetMissing(actors);
            drags.forgetMissing(actors);
            const present = all.map((actor) => describeActor(actor, actors, time));
            return [...present, ...leftovers.update(present, time, actors)];
        },

        /** How high above the ground they are. As of the last view. */
        liftOf: (id: number): number => lifts.of(id),

        /** The ghost of their health bar, see `createBarGhosts`. As of the last view. */
        healthGhostOf: (id: number): number | undefined => healthGhosts.of(id),
    };
}

/** How a body is thrown about by hits, and how it is held by them. */
function joinRecoil(
    recoil: ActorView['recoil'],
    held: ReturnType<Holds['viewOf']>,
): ActorView['recoil'] {
    if (!held?.fold && !held?.tremble) return recoil;
    const { fold, tremble } = held;
    return {
        ...(recoil ?? { give: { x: 0, y: 0 }, flinch: { x: 0, y: 0 } }),
        ...(fold && { fold }),
        ...(tremble && { tremble }),
    };
}

/** Ticks that a strike waits for the picture to come to the attack that it is of. */
const STRIKE_WAITS = 6;

/**
 * Has blades drag as they meet a body, in the pose of whoever strikes. Whether they do is known as the attack takes
 * effect, without hearing of the hit, so that it comes at the right moment with any lag. With `together`, they drag as
 * each hit is seen instead.
 */
function createDrags(content: Content) {
    /** The attack that each one is in the middle of, once it has taken effect. */
    const struck = new Map<
        number,
        {
            skill: SkillName;
            elapsed: number;
            met: boolean;
            now: number;
            meetings: readonly Meeting[];
        }
    >();
    /** Strikes that have just been shown, by who strikes. */
    const strikes = new Map<number, { at: number; seconds: number; slows: number }[]>();
    return {
        meet({ source, drags, share }: Strike, time: number): void {
            const others = (strikes.get(source) ?? []).filter(
                ({ at }) => time - at <= STRIKE_WAITS,
            );
            strikes.set(source, [...others, { at: time, seconds: drags, slows: share }]);
        },

        slow(
            actor: Actor,
            actors: ActorsById,
            pose: ActorView['pose'],
            time: number,
        ): ActorView['pose'] {
            const { id, action } = actor;
            const def = action && getSkillDef(content, action.skill);
            if (!pose || !action?.executed || !def?.attack || pose.progress < 0) {
                struck.delete(id);
                return pose;
            }
            const { skill, elapsed } = action;
            const { cast } = getSkillVfx(content, skill, actor.kind);
            if (cast && cast in EFFECT_FLIGHTS) return pose;
            const before = struck.get(id);
            // Less by a moment is the server correcting it.
            const isSame = before?.skill === skill && elapsed >= before.elapsed - 1;
            const met = isSame
                ? before.met
                : findAim(content, actors, actor, actor, def.area) !== undefined;
            const { recovery } = getSeconds(content, actor, skill);
            const together = getWeight(def.attack, 'together');
            const now = pose.progress * recovery;
            const shown = (strikes.get(id) ?? []).filter(({ at }) => time - at <= STRIKE_WAITS);
            strikes.delete(id);
            // A hit is shown as the blade was seen to pass, so it stays where it was then rather than behind them.
            const from = isSame ? Math.min(before.now, now) : 0;
            const meetings = [
                ...(isSame ? before.meetings : []),
                ...shown.map((one) => ({ ...one, at: from, seconds: one.seconds * together })),
            ];
            struck.set(id, { skill, elapsed, met, now, meetings });
            const seconds = hitFeel[def.attack].drag.value;
            if (WEIGHT.value === 0)
                return met
                    ? { ...pose, progress: dragBlade(pose.progress, seconds, recovery) }
                    : pose;
            const atOnce = met ? [{ at: 0, seconds: seconds * (1 - together), slows: 1 }] : [];
            const all = [...atOnce, ...meetings];
            const progress = dragThrough(
                pose.progress,
                all,
                recovery,
                getWeight(def.attack, 'eases'),
            );
            return { ...pose, progress };
        },

        forgetMissing(actors: ActorsById): void {
            for (const kept of [struck, strikes])
                for (const id of kept.keys()) if (!actors.has(id)) kept.delete(id);
        },
    };
}

/** What the skill in use makes the body do. */
function getPose(content: Content, actor: Actor, actors: ActorsById): ActorView['pose'] {
    if (!actor.action) return undefined;
    const [first, second] = listHandMoves(content, actor, actor.action.skill, getTurn(actor)).map(
        (move) => getHandPose(content, actor, move),
    );
    const windup = getWindupProgress(actor, content);
    const progress = windup === undefined ? getRecoveryProgress(actor, content) : windup - 1;
    if (!first || progress === undefined) return undefined;
    const { name, isLeft } = first;
    const { heading, skill } = actor.action;
    // What comes down on the ground goes there by itself.
    const { cast } = getSkillVfx(content, skill, actor.kind);
    const aim = cast && findAim(content, actors, actor, actor, getSkillDef(content, skill).area);
    return {
        ...{ name, progress },
        ...(MOVES.has(name) && { lasts: getSeconds(content, actor, actor.action.skill) }),
        ...(isLeft && { isLeft }),
        ...(second && { left: second.name }),
        ...(heading !== undefined && { heading }),
        ...(aim && { aimsAt: aim.at }),
    };
}

/** What one hand does in a skill, if that shows, and which of them it is. */
function getHandPose(
    content: Content,
    actor: Actor,
    { skill, turn }: ReturnType<typeof listHandMoves>[number],
) {
    const { pose } = getSkillVfx(content, skill, actor.kind);
    if (!pose) return undefined;
    const held = getHeldInTurn(content, actor, skill, turn);
    // Fists take turns as well.
    const isLeft = held ? held.slot === 'offHand' : turn % 2 === 1;
    return { name: typeof pose === 'string' ? pose : choosePose(pose, held?.weapon), isLeft };
}

/** What a skill looks like with this weapon, or with bare hands. */
const choosePose = (poses: PoseByWeapon, weapon: WeaponDef | undefined): Pose =>
    (weapon && weapon.fights !== 'mixed' ? poses[weapon.fights] : undefined) ?? poses.otherwise;

/** How long a skill takes before and after it takes effect, as fast as someone uses it now. */
function getSeconds(content: Content, actor: Actor, skill: SkillName) {
    const { windup, recovery } = getSkillDef(content, skill);
    const speed = getSkillSpeed(content, actor, 'heard', skill);
    return { windup: windup / speed, recovery: recovery / speed };
}

/** The colour of the ghosts that the skill in use leaves behind, if it does. */
function getGhost(content: Content, actor: Actor): number | undefined {
    if (!actor.action) return undefined;
    const { skill } = actor.action;
    // Those who go nowhere this time leave none.
    if (getCarries(content, actor, skill) && !getCarriesNow(content, actor)) return undefined;
    // Of two weapons at once, the one that takes them along has them.
    for (const { skill: one, turn } of listHandMoves(content, actor, skill, getTurn(actor))) {
        const { ghosts, theme } = getSkillVfx(content, one, actor.kind, '', actor, turn);
        if (ghosts) return theme.main;
    }
    return undefined;
}

/** The colour of the first buff that gives one. */
function getTint(content: Content, { buffs }: Actor): number | undefined {
    for (const buff in buffs) {
        const { vfx, theme } = getBuffDef(content, buff);
        if (vfx?.tints && theme) return theme.main;
    }
    return undefined;
}

/** How much of its dress someone wears, if a buff counts that, see `BuffVfx.dresses`. */
function getDress(content: Content, actor: Actor): DressView | undefined {
    const { buffs } = actor;
    const kept = getActorDef(content, actor).ties?.kept;
    if (kept === undefined) return undefined;
    const { vfx, maxStacks = 1 } = getBuffDef(content, kept);
    if (!vfx?.dresses) return undefined;
    return {
        worn: (buffs[kept]?.stacks ?? 0) / maxStacks,
        isChanged: Object.keys(buffs).some((buff) => getBuffDef(content, buff).vfx?.changesDress),
    };
}

/** What the first buff that says so has made of a body. */
function getBodyState(content: Content, { buffs }: Actor): ActorView['state'] {
    for (const buff in buffs) {
        const { vfx } = getBuffDef(content, buff);
        if (vfx?.body) return vfx.body;
    }
    return undefined;
}

/** How strongly buffs make a body glow, see `BuffVfx.glows`. The strongest one shows. */
function getGlow(content: Content, { buffs }: Actor): ActorView['glow'] {
    let glow: ActorView['glow'];
    for (const [buff, { stacks }] of Object.entries(buffs)) {
        const { vfx, theme } = getBuffDef(content, buff);
        if (!vfx?.glows || !theme) continue;
        const strength = getMarkStrength(vfx, stacks);
        if (!glow || strength > glow.strength) glow = { color: theme.main, strength };
    }
    return glow;
}

/** What buffs leave on a body, see `BuffVfx.coat`. Of several that leave the same, the strongest shows. */
function getCoats(content: Content, { buffs }: Actor): ActorView['coats'] {
    let coats: ActorView['coats'];
    for (const [buff, { stacks }] of Object.entries(buffs)) {
        const { vfx, theme } = getBuffDef(content, buff);
        if (!vfx?.coat || !theme) continue;
        const strength = getMarkStrength(vfx, stacks);
        if (strength > (coats?.[vfx.coat]?.strength ?? 0))
            coats = { ...coats, [vfx.coat]: { strength, theme } };
    }
    return coats;
}

/** How high everyone is. Buffs of others come without their time, so it is measured here. */
function createLifts(content: Content) {
    interface Lift {
        /** Ticks that it has been in the air since it was thrown there. Undefined unless it still is. */
        flown: number | undefined;
        height: number;
        updatedAt: number;
        /** How far it still goes up from a jolt. */
        toRise: number;
        /** How far what jolts them had built up, see `BuffVfx.jolts`. */
        jolted: number;
    }
    const lifts = new Map<number, Lift>();
    const getJolted = (buffs: Actor['buffs']) => {
        let most = 0;
        for (const [name, { stacks }] of Object.entries(buffs))
            if (stacks > most && getBuffDef(content, name).vfx?.jolts) most = stacks;
        return most;
    };
    return {
        /** Call once per frame for everyone. Returns the height above the ground. */
        update(actor: Actor, time: number): number {
            const { id, buffs } = actor;
            const lift = lifts.get(id) ?? {
                ...{ flown: undefined, height: 0, updatedAt: time, toRise: 0, jolted: 0 },
            };
            // Time goes back where the clock is put right by the server's, and nobody falls up for that.
            const passed = Math.max(0, time - lift.updatedAt);
            const jolted = getJolted(buffs);
            if (jolted > lift.jolted) lift.toRise = LIFT.jolt;
            lift.jolted = jolted;
            const buff = Object.keys(buffs).find((name) => getBuffDef(content, name).vfx?.lifts);
            if (buff === undefined) {
                // Back down, if it isn't there yet.
                const fallen = (passed / TICK_RATE) * LIFT.fallPerSecond;
                // Up as fast as it comes down, and then down.
                const rise = Math.min(lift.toRise, fallen);
                lift.toRise -= rise;
                const height = rise > 0 ? lift.height + rise : lift.height - fallen;
                if (height > 0 || jolted > 0)
                    lifts.set(id, {
                        ...lift,
                        flown: undefined,
                        height: Math.max(0, height),
                        updatedAt: time,
                    });
                else lifts.delete(id);
                return Math.max(0, height);
            }
            // Up and down again, for as long as the buff lasts.
            const ticks = toTicks(getBuffDef(content, buff).seconds ?? 1);
            // Whoever is still coming down starts from where they are on the way up.
            const already = Math.asin(Math.min(1, lift.height / LIFT.height)) / Math.PI;
            const flown = lift.flown === undefined ? already * ticks : lift.flown + passed;
            const height = Math.sin(Math.PI * Math.min(1, flown / ticks)) * LIFT.height;
            lifts.set(id, { ...lift, flown, height, updatedAt: time });
            return Math.max(0, height);
        },

        of: (id: number): number => lifts.get(id)?.height ?? 0,

        forgetMissing(actors: ActorsById): void {
            for (const id of lifts.keys()) if (!actors.has(id)) lifts.delete(id);
        },
    };
}
