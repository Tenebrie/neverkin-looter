import { getMaxHealth } from '../../sim/actorStats.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef } from '../../sim/content.ts';
import {
    BARRIER,
    countEvasion,
    getEvasionSeconds,
    getSettledBarrier,
    getMaxEvasionCharges,
    reduceByArmor,
} from '../../sim/defences.ts';
import { getSlotsFor } from '../../sim/inventory.ts';
import type { Item } from '../../sim/items.ts';
import { getItemDef } from '../../sim/items.ts';
import { getExperienceAt } from '../../sim/levels.ts';
import { getSkillIn, hasWeapon } from '../../sim/skills.ts';
import { getCriticalChance, getCriticalDamage, getPointShare } from '../../sim/statPoints.ts';
import { getPower, getPowerWorth, getStats, getWeapons, getWeaponSpeed } from '../../sim/stats.ts';
import type { Actor } from '../../sim/world.ts';
import type { Build } from '../expectedCurve.ts';
import { getExpected, IDEAL_MOB } from '../expectedCurve.ts';
import { average } from './gearedLife.ts';
import { getFirstBase, listNewBases } from './plainContent.ts';

// A player who wears whatever is best for what they want, and never thinks about anything else.

/** The share of each power that the skill of a second has which they are supposed to use, by the agreed prices. */
const SKILLS: Readonly<Record<Build, { attack: number; spell: number }>> = {
    attack: { attack: 1, spell: 0 },
    hybrid: { attack: 0.7, spell: 0.7 },
    spell: { attack: 0, spell: 1 },
};

/** How much more they care about dealing damage than about surviving it. */
const TOUGHNESS_WEIGHT = 0.5;
/** So that nobody stands there forever. */
const LEAST_LOST = 0.01;

/** How long someone stands in front of an ideal mob of a level that hits once a second, without healing. */
export function getSecondsToDie(content: Content, actor: Actor, level: number): number {
    const hit = getExpected(IDEAL_MOB.damagePerSecond, level);
    const stats = getStats(content, actor);
    const pool = getMaxHealth(content, actor) + getSettledBarrier(content, actor);
    const plain = reduceByArmor(stats.armor, hit);
    // What a charge saves, first with all that they have, and then with each as it comes back.
    const saved = plain - reduceByArmor(stats.armor, hit - countEvasion(stats, 1, hit).evaded);
    const charges = getMaxEvasionCharges(content, actor);
    const returning = charges > 0 ? Math.min(1, 1 / getEvasionSeconds(content, actor)) : 0;
    // Under fire, hardly any barrier is there to fade.
    const generated = Math.max(0, stats.barrier) * BARRIER.fades;
    const lost = plain - returning * saved - generated;
    return (pool + charges * saved) / Math.max(LEAST_LOST, lost);
}

/** What gear is worth to someone. Only to be compared with that of other gear at the same level. */
export function rateGear(content: Content, actor: Actor, level: number, build: Build): number {
    const stats = getStats(content, actor);
    const { attack, spell } = SKILLS[build];
    // Two weapons take turns, so both count.
    const turns = Math.max(1, getWeapons(content, actor).length);
    const hits = Array.from({ length: turns }, (_, turn) =>
        getPower(content, actor, 'attack', 0.5, turn),
    );
    const damage =
        (attack && attack * average(hits)) +
        (spell && spell * getPower(content, actor, 'spell') * getPowerWorth(content, 'spell'));
    const chance = Math.min(1, getCriticalChance(content, actor, stats));
    const offence =
        damage *
        getWeaponSpeed(content, actor) *
        (1 + getPointShare(content, actor, stats.haste)) *
        (1 + getPointShare(content, actor, stats.might)) *
        (1 + stats.moreDamage) *
        (1 + chance * getCriticalDamage(content, actor, stats));
    return offence * getSecondsToDie(content, actor, level) ** TOUGHNESS_WEIGHT;
}

export function setLevel(content: Content, actor: Actor, level: number): void {
    if (content.levels) actor.experience = getExperienceAt(content.levels, level);
}

/** Whether they can still use both of their basic skills. */
export const canFight = (content: Content, actor: Actor): boolean =>
    ([0, 'secondary'] as const).every((slot) => {
        const skill = getSkillIn(content, actor, slot);
        return skill !== undefined && hasWeapon(content, actor, skill);
    });

/**
 * Goes through what someone found, and puts on whatever is better than what they wear. Returns how many
 * of them they put on. Nobody turns into something else, as that comes with other skills.
 */
export function wearBest(
    content: Content,
    actor: Actor,
    found: readonly Item[],
    level: number,
    build: Build,
): number {
    const { body } = getActorDef(content, actor);
    if (!body || !actor.inventory) return 0;
    const before = new Set(Object.values(actor.inventory.worn).map(({ id }) => id));
    let best = rateGear(content, actor, level, build);
    const tryOn = (item: Item): boolean => {
        const had = actor.inventory!;
        let chosen = had;
        for (const { name } of body.slots) {
            const slots = getSlotsFor(content, body, had, item, name);
            if (!slots) continue;
            const replaced = new Set(slots.map((slot) => had.worn[slot.name]?.id));
            const kept = Object.entries(had.worn).filter(([, { id }]) => !replaced.has(id));
            const worn = Object.fromEntries([
                ...kept,
                ...slots.map((slot) => [slot.name, item] as const),
            ]);
            actor.inventory = { ...had, worn };
            const rating = canFight(content, actor) ? rateGear(content, actor, level, build) : 0;
            if (rating <= best) continue;
            best = rating;
            chosen = actor.inventory;
        }
        actor.inventory = chosen;
        return chosen !== had;
    };
    const candidates = found.filter(({ kind }) => {
        const { memento, turnsInto } = getItemDef(content, kind);
        return !memento && turnsInto === undefined;
    });
    // What was no better at first can be once something else is on, such as a second weapon.
    for (let isBetter = true; isBetter;)
        isBetter = candidates
            .filter(({ id }) => !Object.values(actor.inventory!.worn).some((one) => one.id === id))
            .map(tryOn)
            .includes(true);
    return new Set(
        Object.values(actor.inventory.worn).flatMap(({ id }) => (before.has(id) ? [] : [id])),
    ).size;
}

/**
 * Has someone use the new bases of weapons from the level on at which they begin: theirs become the new
 * ones and keep their affixes, and they take another one instead if that suits them better.
 */
export function takeNewBases(
    content: Content,
    actor: Actor,
    level: number,
    build: Build,
    createId: () => number,
): void {
    const bases = listNewBases(content, level);
    if (!actor.inventory || bases.length === 0) return;
    const renew = (item: Item): Item => {
        const first = getFirstBase(content, item.kind);
        const base = first && bases.find((one) => one.first === first);
        return base ? { ...item, kind: base.kind, level } : item;
    };
    const worn = Object.fromEntries(
        Object.entries(actor.inventory.worn).map(([slot, item]) => [slot, renew(item)] as const),
    );
    actor.inventory = { ...actor.inventory, worn };
    // Two of each, for both hands.
    const plain = [...bases, ...bases].map(({ kind }) => ({ kind, level, id: createId() }));
    wearBest(content, actor, plain, level, build);
}
