import { getMaxHealth } from './actorStats.ts';
import { getTargetState } from './affixes.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getBuffDef } from './content.ts';
import type { DamageMix, DamageType, HarmfulType, Stats } from './stats.ts';
import {
    getAgainstStats,
    getFirmness,
    getMainType,
    getStats,
    isHealingType,
    resistanceOf,
    WEAPON_TYPES,
} from './stats.ts';
import type { Actor, World } from './world.ts';

// What stands between a hit and someone's health: evasion charges, armor, resistances that wear down as they are
// used, and a barrier that fills up again after a pause. In that order. Whoever evades all of a hit was never touched, so
// nothing else may have had a part in it. Armor then costs nothing, and what it took, no resistance has to wear down for.

/** Armor takes half off a hit this many times its size. */
const ARMOR_SCALE = 5;
/** The evasion charges that anyone with evasion has, and how many seconds one of them takes to come back, by nature. */
export const EVASION = { charges: 2, seconds: 4 };
/** Absorbs floating point error, so that a hit as large as a charge doesn't need two. */
const TINY = 1e-6;
/** The damage that a point of resistance holds, as a share of maximum health. */
const RESISTANCE_FACTOR = 0.01;
/** A resistance starts to refill after this long without a hit of its type. */
const RESISTANCE_PAUSE = 3;
/** The points that a resistance refills each second, by nature, however much each of them holds. */
const RESISTANCE_REFILL = 5;
/** A barrier starts to fill up again after this long without a hit. */
const BARRIER_PAUSE = 4;
/** How long an empty barrier takes to fill up again. */
const BARRIER_REFILL = 2;

/** How many evasion charges someone has when all are back. None without evasion. */
export function getMaxEvasionCharges(content: Content, actor: Actor): number {
    const { evasion, evasionCharges } = getStats(content, actor);
    return evasion > 0 ? Math.max(0, EVASION.charges + Math.floor(evasionCharges)) : 0;
}

/** How many of them they could use now. */
export const getEvasionCharges = (content: Content, actor: Actor): number =>
    Math.max(0, getMaxEvasionCharges(content, actor) - (actor.evasion?.spent ?? 0));

/** Seconds that an evasion charge takes to come back. */
export const getEvasionSeconds = (content: Content, actor: Actor): number =>
    EVASION.seconds / Math.max(0.1, 1 + getStats(content, actor).evasionRecovery);

/**
 * What evasion takes off a hit of this size: as many charges as it needs, of which the last may be more than that. What
 * it leaves goes on to the other defences.
 */
export function countEvasion(
    { evasion, evasionThreshold }: Pick<Stats, 'evasion' | 'evasionThreshold'>,
    charges: number,
    hit: number,
): { evaded: number; used: number } {
    if (evasion <= 0 || hit <= 0 || hit < evasionThreshold) return { evaded: 0, used: 0 };
    const used = Math.min(charges, Math.ceil(hit / evasion - TINY));
    return { evaded: Math.min(hit, used * evasion), used };
}

/** Its armor, after what its buffs melt away. With stats for one hit, that against it. */
export function getArmor(
    content: Content,
    actor: Actor,
    stats: Stats = getStats(content, actor),
): number {
    let { armor } = stats;
    for (const [name, { stacks }] of Object.entries(actor.buffs)) {
        const factor = getBuffDef(content, name).armorFactor;
        if (factor !== undefined) armor *= factor ** stacks;
    }
    return Math.max(0, armor);
}

/** What is left of a hit of this size after armor. */
export const reduceByArmor = (armor: number, hit: number): number =>
    hit <= 0 ? hit : hit * (1 - armor / (armor + ARMOR_SCALE * hit));

/** How much damage each point of its resistances holds. */
export const getResistanceFactor = (content: Content, actor: Actor): number =>
    getMaxHealth(content, actor) * RESISTANCE_FACTOR * getFirmness(content, actor);

/** What its resistance to a type is now, after wearing down. Can be above 100. */
export const getResistance = (
    content: Content,
    actor: Actor,
    type: HarmfulType,
    stats: Stats = getStats(content, actor),
): number => stats[resistanceOf(type)] - (actor.ablation?.[type]?.lost ?? 0);

/** All the damage that a resistance can still take away, whatever comes. */
export const getResistanceLeft = (content: Content, actor: Actor, type: HarmfulType): number =>
    Math.max(0, getResistance(content, actor, type)) * getResistanceFactor(content, actor);

export const getMaxBarrier = (content: Content, actor: Actor): number =>
    Math.max(0, getStats(content, actor).barrier);

export const getBarrier = (content: Content, actor: Actor): number =>
    Math.min(getMaxBarrier(content, actor), actor.barrier?.left ?? Infinity);

/** What a hit did, after every defence. */
export interface Defended {
    /** What evasion took away. */
    evaded: number;
    /** It took away all of it, so that the hit never touched them. */
    isEvaded: boolean;
    /** What it took from barrier and health together. */
    dealt: number;
    /** The part of that which the barrier took. */
    shielded: number;
    /** What resistances took away, and so wore down. */
    resisted: number;
    /** The same for each type, where its resistance took some. */
    resistedByType: Partial<Record<DamageType, number>>;
    /** The type of the largest part of it, before defences. */
    mainType: DamageType;
    /** Resistances that took all of every hit until this one wore them below 100. */
    broken: DamageType[];
    /** What each type dealt, before the barrier. */
    parts: Partial<Record<DamageType, number>>;
    /** Whether it emptied a barrier that had something left. */
    barrierBroken: boolean;
}

/**
 * Takes a hit through evasion, armor, resistances and barrier, which wear down as they do. Of only harmful types,
 * see `getHarm`. What its affixes add against whoever it is `from` counts too.
 */
export function defend(
    content: Content,
    world: Pick<World, 'tick'>,
    target: Actor,
    amount: number,
    types: DamageMix,
    from?: Actor,
): Defended {
    const usual = getStats(content, target);
    const stats =
        (from && getAgainstStats(content, target, usual, () => getTargetState(content, from))) ??
        usual;
    const { evaded, used } = countEvasion(stats, getEvasionCharges(content, target), amount);
    if (used > 0) {
        const { spent = 0, recovered = 0 } = target.evasion ?? {};
        target.evasion = { spent: spent + used, recovered };
    }
    const reaching = amount - evaded;
    if (evaded > 0 && reaching <= 0) return { ...passDefences(0, types), evaded, isEvaded: true };
    const armor = getArmor(content, target, stats);
    const factor = getResistanceFactor(content, target);
    let dealt = 0;
    let resisted = 0;
    let mainType: DamageType = 'physical';
    let mainPart = 0;
    let ablation = target.ablation;
    const broken: DamageType[] = [];
    const parts: Partial<Record<DamageType, number>> = {};
    const resistedByType: Partial<Record<DamageType, number>> = {};
    for (const [type, share] of Object.entries(types) as [DamageType, number][]) {
        if (isHealingType(type)) continue;
        let part = reaching * share;
        if (part > mainPart) [mainType, mainPart] = [type, part];
        if (WEAPON_TYPES.includes(type)) part = reduceByArmor(armor, part);
        const resistance = getResistance(content, target, type, stats);
        if (resistance < 0) part *= 1 - resistance / 100;
        else if (resistance > 0 && part > 0) {
            const taken = (part * Math.min(100, resistance)) / 100;
            part -= taken;
            resisted += taken;
            resistedByType[type] = (resistedByType[type] ?? 0) + taken;
            const lost = (ablation?.[type]?.lost ?? 0) + taken / factor;
            ablation = { ...ablation, [type]: { lost, since: world.tick } };
            if (resistance >= 100 && resistance - taken / factor < 100) broken.push(type);
        }
        dealt += part;
        parts[type] = (parts[type] ?? 0) + part;
    }
    if (ablation) target.ablation = ablation;
    const barrier = getBarrier(content, target);
    const shielded = Math.min(barrier, dealt);
    if (getMaxBarrier(content, target) > 0 && dealt > 0)
        target.barrier = { left: barrier - shielded, since: world.tick };
    const barrierBroken = barrier > 0 && shielded >= barrier;
    return {
        ...{ evaded, isEvaded: false, dealt, shielded, resisted, resistedByType },
        ...{ mainType, broken, parts, barrierBroken },
    };
}

/** What a hit that is already through the defences deals: all of it, and nothing wears down. */
export const passDefences = (amount: number, types: DamageMix): Defended => ({
    evaded: 0,
    isEvaded: false,
    dealt: amount,
    shielded: 0,
    resisted: 0,
    resistedByType: {},
    mainType: getMainType(types),
    broken: [],
    parts: Object.fromEntries(Object.entries(types).map(([type, share]) => [type, amount * share])),
    barrierBroken: false,
});

/** How long its barrier waits after a hit before it fills up again, in seconds. */
export const getBarrierPause = (content: Content, actor: Actor): number =>
    Math.max(0, BARRIER_PAUSE - getStats(content, actor).barrierSooner);

/**
 * Call once per tick for the living: refills evasion, barrier and resistances. Returns whether its barrier
 * filled up again.
 */
export function recover(content: Content, world: World, actor: Actor): boolean {
    const stats = getStats(content, actor);
    let refilled = false;
    if (actor.evasion) {
        // One after another, also without the item that they are from, so that taking it off is no way to have them back.
        const { spent } = actor.evasion;
        const recovered =
            actor.evasion.recovered + 1 / (getEvasionSeconds(content, actor) * TICK_RATE);
        if (recovered < 1 - TINY) actor.evasion = { spent, recovered };
        else if (spent > 1) actor.evasion = { spent: spent - 1, recovered: 0 };
        else delete actor.evasion;
    }
    if (actor.barrier) {
        const max = getMaxBarrier(content, actor);
        const { left, since } = actor.barrier;
        // Once there is less room than what is left, or none as its item is off, it stays as it is:
        // forgotten, it would come back full with the item.
        if (left < max && world.tick - since >= getBarrierPause(content, actor) * TICK_RATE) {
            const next = left + max / (BARRIER_REFILL * TICK_RATE);
            refilled = next >= max;
            if (refilled) delete actor.barrier;
            else actor.barrier = { left: next, since };
        }
    }
    if (actor.ablation) {
        const refill = (RESISTANCE_REFILL * (1 + stats.naturalResistanceRecovery)) / TICK_RATE;
        const calm = world.tick - RESISTANCE_PAUSE * TICK_RATE;
        type Worn = [string, { lost: number; since: number }];
        const next = Object.entries(actor.ablation).flatMap(([type, worn]): Worn[] => {
            if (worn.since > calm) return [[type, worn]];
            const lost = worn.lost - refill;
            return lost > 0 ? [[type, { ...worn, lost }]] : [];
        });
        if (next.length === 0) delete actor.ablation;
        else actor.ablation = Object.fromEntries(next);
    }
    return refilled;
}
