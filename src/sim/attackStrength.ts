import { getDamageDealt } from './actorStats.ts';
import { isUnique } from './affixes.ts';
import type { Content, SkillDef } from './content.ts';
import { getSkillDef, isPlayer } from './content.ts';
import { getLevel } from './levels.ts';
import type { SkillName } from './names.ts';
import { getCriticalChance, getCriticalDamage } from './statPoints.ts';
import { getIncrease, getSkillMix, getSkillValues, getStats } from './stats.ts';
import type { WeaponDef } from './weapons.ts';
import type { Actor } from './world.ts';
import type { WeaponTurn } from './weaponTurns.ts';

// How strong an attack is, as one number for whatever shows it, such as the floor that it breaks. No rule goes by it.

/** What someone has to be to attack. */
type Attacker = Pick<Actor, 'kind' | 'body' | 'gender' | 'inventory' | 'buffs' | 'experience'>;

/** The share of a usual player's health that an attack of a monster takes which counts as 1. */
const USUAL_SHARE = 0.1;

/** What a skill deals in all to someone who stands where it goes, by the numbers that it declares. */
export const getDeclaredDamage = (
    skill: SkillDef,
    values: Readonly<Record<string, number>> = skill.values ?? {},
): number => skill.dealsInAll?.(values) ?? values.damage ?? 0;

/** What a skill deals in all before any defences, without critical hits and what multiplies all of its user's damage. */
export function getDamageInAll(
    content: Content,
    actor: Attacker,
    skill: SkillName,
    turn: WeaponTurn = 0,
): number {
    const values = getSkillValues(content, actor, skill, 0.5, turn);
    const mix = getSkillMix(content, actor, skill, turn);
    const increase = getIncrease(content, actor, getStats(content, actor), mix);
    return getDeclaredDamage(getSkillDef(content, skill), values) * increase;
}

/** The same with everything that its user has, and critical hits as often as they come on average. */
function getUsualDamage(content: Content, actor: Attacker, skill: SkillName, turn: WeaponTurn) {
    const stats = getStats(content, actor);
    const chance = Math.min(1, Math.max(0, getCriticalChance(content, actor, stats)));
    const critical = 1 + chance * getCriticalDamage(content, actor, stats);
    const dealt = getDamageDealt(content, actor, skill);
    return getDamageInAll(content, actor, skill, turn) * dealt * critical;
}

/**
 * The plain weapon that someone of this level would hold in place of this one: a base of the same kind that drops there,
 * and of several the one that is about as fast. Undefined if there is none, as for a kind that only uniques are of.
 */
function findPlainWeapon(
    { items = {} }: Content,
    { kind, speed = 1 }: WeaponDef,
    level: number,
): string | undefined {
    const differs = (one: number = 1) => Math.abs(one - speed);
    const [closest] = Object.entries(items)
        .flatMap(([name, def]) => {
            const { from = 1, to = Infinity } = def.dropLevels ?? {};
            const isPlain = def.weapon?.kind === kind && !isUnique(def);
            return isPlain && level >= from && level <= to
                ? [{ name, off: differs(def.weapon?.speed) }]
                : [];
        })
        .sort((one, other) => one.off - other.off);
    return closest?.name;
}

/** What was worked out for plain weapons, which stays the same for everyone alike. */
const baselines = new WeakMap<Content, Map<string, number>>();

/** What the same attack deals with plain weapons of the same kinds and nothing else on, at its user's level. */
function getBaseline(
    content: Content,
    actor: Attacker,
    skill: SkillName,
    turn: WeaponTurn,
): number {
    const { kind, body, gender, inventory } = actor;
    const level = getLevel(content, actor);
    const worn = Object.entries(inventory?.worn ?? {}).flatMap(([slot, item]) => {
        const def = content.items?.[item.kind];
        if (!def?.weapon) return [];
        const plain = findPlainWeapon(content, def.weapon, level) ?? item.kind;
        return [[slot, { id: item.id, kind: plain }] as const];
    });
    const key = [
        ...[kind, body, gender, level, skill, turn],
        ...worn.map(([slot, item]) => `${slot} ${item.kind}`),
    ].join();
    const known = baselines.get(content) ?? new Map<string, number>();
    baselines.set(content, known);
    const before = known.get(key);
    if (before !== undefined) return before;
    const plain: Attacker = {
        ...{ kind, buffs: {} },
        ...(body !== undefined && { body }),
        ...(gender !== undefined && { gender }),
        ...(actor.experience !== undefined && { experience: actor.experience }),
        ...(inventory && { inventory: { ...inventory, worn: Object.fromEntries(worn) } }),
    };
    const damage = getUsualDamage(content, plain, skill, turn);
    known.set(key, damage);
    return damage;
}

/**
 * How strong an attack is right now, before any defences. For players 1 is what it deals with a plain weapon of the same
 * kind at their level, and for monsters what takes a tenth of a usual player's health there, see `AuctionDef`. Also 1 for
 * what deals no damage.
 */
export function getAttackStrength(
    content: Content,
    actor: Attacker,
    skill: SkillName,
    turn: WeaponTurn = 0,
): number {
    const usual = getUsualDamage(content, actor, skill, turn);
    if (usual <= 0) return 1;
    const baseline = isPlayer(content, actor)
        ? getBaseline(content, actor, skill, turn)
        : (content.auction?.getTypicalHealth(actor) ?? 0) * USUAL_SHARE;
    return baseline > 0 ? usual / baseline : 1;
}
