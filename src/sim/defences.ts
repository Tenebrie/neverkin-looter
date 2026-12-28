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
// used, and a barrier that is generated all the time and fades by a share of itself. In that order. Whoever evades all of
// a hit was never touched, so nothing else may have had a part in it. Armor then costs nothing, and what it took, no
// resistance has to wear down for.

/** Armor takes half off a hit this many times its size. */
const ARMOR_SCALE = 5;
/** The evasion charges that anyone with evasion has, and how many seconds one of them takes to come back, by nature. */
export const EVASION = { charges: 2, seconds: 4 };
/** Absorbs floating point error, so that a hit as large as a charge doesn't need two. */
const TINY = 1e-6;
/** The damage that a point of resistance holds, as a share of maximum health. */
const RESISTANCE_FACTOR = 0.01;
/** A resistance starts to refill after this long without a hit of its type. */
export const RESISTANCE_PAUSE = 3;
/** The points that a resistance refills each second, by nature, however much each of them holds. */
const RESISTANCE_REFILL = 5;
/**
 * The share of itself that a barrier loses every second, by nature. As much as this takes from someone's barrier stat is
 * generated in the same time, so that is where it settles. Less than `settled` away from there, it is there. `shown` is
 * the part of someone's health that shows as a full one if they have none of their own.
 */
export const BARRIER = { fades: 0.2, settled: 0.1, shown: 0.2 };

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

/** The share of itself that someone's barrier loses every second, by which it also gets back to where it settles. */
export const getBarrierFading = (content: Content, actor: Actor): number =>
    BARRIER.fades / Math.max(0.1, 1 + getStats(content, actor).barrierRetention);

/** Where someone's barrier settles, whether it is above or below that now. Nothing without a barrier of their own. */
export function getSettledBarrier(content: Content, actor: Actor): number {
    const generated = Math.max(0, getStats(content, actor).barrier) * BARRIER.fades;
    return generated / getBarrierFading(content, actor);
}

/** The barrier that shows as full on someone: where theirs settles, or for one that they only got, a part of their health. */
export const getBarrierScale = (content: Content, actor: Actor): number =>
    getSettledBarrier(content, actor) || getMaxHealth(content, actor) * BARRIER.shown;

/** Adds to someone's barrier, or takes from it, whether they have one of their own or not. What is too much fades. */
export function changeBarrier(actor: Actor, by: number): void {
    const next = (actor.barrier ?? 0) + by;
    if (next > TINY) actor.barrier = next;
    else delete actor.barrier;
}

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
    const shielded = Math.min(target.barrier ?? 0, dealt);
    if (shielded > 0) changeBarrier(target, -shielded);
    return {
        ...{ evaded, isEvaded: false, dealt, shielded, resisted, resistedByType },
        ...{ mainType, broken, parts },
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
});

/** Call once per tick for the living: brings back evasion charges and resistances, and lets the barrier settle. */
export function recover(content: Content, world: World, actor: Actor): void {
    const stats = getStats(content, actor);
    if (actor.evasion) {
        // One after another, also without the item that they are from, so that taking it off is no way to have them back.
        const { spent } = actor.evasion;
        const recovered =
            actor.evasion.recovered + 1 / (getEvasionSeconds(content, actor) * TICK_RATE);
        if (recovered < 1 - TINY) actor.evasion = { spent, recovered };
        else if (spent > 1) actor.evasion = { spent: spent - 1, recovered: 0 };
        else delete actor.evasion;
    }
    const settled = getSettledBarrier(content, actor);
    const { barrier = 0 } = actor;
    if (barrier !== settled) {
        const next =
            settled + (barrier - settled) * Math.exp(-getBarrierFading(content, actor) / TICK_RATE);
        actor.barrier = Math.abs(next - settled) < BARRIER.settled ? settled : next;
        if (actor.barrier === 0) delete actor.barrier;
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
}
