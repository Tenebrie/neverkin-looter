import type { AffixDef } from '../../sim/affixes.ts';
import { canRollOn, getAlteredDef, listTiers } from '../../sim/affixes.ts';
import type { Content } from '../../sim/content.ts';
import type { Inventory } from '../../sim/inventory.ts';
import type { Item } from '../../sim/items.ts';
import type { Host } from '../../sim/simulation.ts';
import type { Build, EnemyCount } from '../expectedCurve.ts';
import { BUILD_NAMES } from '../expectedCurve.ts';
import type { AffixGain, MeasuredAffix } from '../measurements.ts';
import { runBasicFight } from './basicFight.ts';
import { getSecondsToDie } from './gearedPlayer.ts';
import type { LifeSetup } from './measureLife.ts';
import { startLife } from './measureLife.ts';
import type { RiftSurvey } from './riftHaul.ts';

// What each affix is worth, in two ways. The first is the same player in the same fight with one of it and with
// none. The second compares those who happen to wear it with those who don't, which also counts whatever else
// the lucky ones have.

/** The highest that the game goes today, where players wear the most. */
export const AFFIX_LEVEL = 10;
const FIGHT_SECONDS = 25;

type Worn = Inventory['worn'];

export interface AffixLifeSetup extends Pick<LifeSetup, 'kind' | 'build' | 'seed'> {
    /** Whether they also try every affix, which takes the longest. */
    tries: boolean;
}

export interface AffixLife {
    kind: string;
    build: Build;
    /** The affixes on what they wear. */
    wears: readonly string[];
    damage: Readonly<Record<EnemyCount, number>>;
    /** What one of each affix adds to them, as a share. Those that nothing they wear can have are missing. */
    gains: Readonly<Record<string, AffixGain>>;
}

/** Changes what someone wears item by item. Something in two slots stays one thing. */
function changeWorn(worn: Worn, change: (item: Item) => Item): Worn {
    const changed = new Map<number, Item>();
    for (const item of Object.values(worn))
        if (!changed.has(item.id)) changed.set(item.id, change(item));
    return Object.fromEntries(
        Object.entries(worn).map(([slot, item]) => [slot, changed.get(item.id) ?? item] as const),
    );
}

const listAffixes = (worn: Worn): string[] => [
    ...new Set(Object.values(worn).flatMap(({ affixes = [] }) => affixes.map(({ id }) => id))),
];

export const removeAffix = (worn: Worn, id: string): Worn =>
    changeWorn(worn, (item) => {
        if (!item.affixes?.some((one) => one.id === id)) return item;
        const { affixes, ...bare } = item;
        const others = affixes.filter((one) => one.id !== id);
        return others.length > 0 ? { ...bare, affixes: others } : bare;
    });

/** What an affix comes to with a middling roll of its third tier, or of its worst if it has fewer. */
export function getMiddleValue(affix: AffixDef, level: number): number | undefined {
    const tier = listTiers(affix, level).slice(0, 3).at(-1);
    return tier && Math.round((tier.min + tier.max) / 2);
}

/** Puts an affix on the first thing worn that can have it, beside what it has. Undefined if nothing can. */
export function addAffix(
    content: Content,
    worn: Worn,
    id: string,
    level: number,
): Worn | undefined {
    const affix = content.affixes?.[id];
    const value = affix && getMiddleValue(affix, level);
    if (!affix || value === undefined) return undefined;
    const target = Object.values(worn).find((item) =>
        canRollOn(affix, getAlteredDef(content, item)),
    );
    if (!target) return undefined;
    return changeWorn(worn, (item) =>
        item.id === target.id
            ? { ...item, affixes: [...(item.affixes ?? []), { id, value }] }
            : item,
    );
}

/** Lives up to `AFFIX_LEVEL`, and fights there as they are and, if they try them, with and without each affix. */
export async function measureAffixLife(
    content: Content,
    { kind, build, seed, tries }: AffixLifeSetup,
    surveys: readonly (readonly RiftSurvey[])[],
    host: Host,
): Promise<AffixLife> {
    const life = startLife(content, { kind, build, seed }, surveys);
    for (let level = 1; level < AFFIX_LEVEL; level++) {
        life.reach(level);
        life.clearLevel(level);
    }
    life.reach(AFFIX_LEVEL);
    const { actor } = life;
    const { inventory } = actor;
    if (!inventory) throw new Error(`A ${kind} wears nothing`);

    const measure = async (worn: Worn): Promise<AffixGain> => {
        const fight = async (enemies: EnemyCount) => {
            const setup = {
                kind,
                level: AFFIX_LEVEL,
                enemies,
                routine: 'both',
                seed,
                worn,
            } as const;
            return (await runBasicFight(content, { ...setup, seconds: FIGHT_SECONDS }, host))
                .average;
        };
        actor.inventory = { ...inventory, worn };
        const seconds = getSecondsToDie(content, actor, AFFIX_LEVEL);
        actor.inventory = inventory;
        return { 1: await fight(1), 5: await fight(5), survival: seconds };
    };
    const asTheyAre = await measure(inventory.worn);
    const wears = listAffixes(inventory.worn);
    const gains: Record<string, AffixGain> = {};
    for (const [id, affix] of tries ? Object.entries(content.affixes ?? {}) : []) {
        if (affix.shelved || (affix.onlyFor !== undefined && affix.onlyFor !== kind)) continue;
        const without = wears.includes(id) ? removeAffix(inventory.worn, id) : inventory.worn;
        const having = addAffix(content, without, id, AFFIX_LEVEL);
        if (!having) continue;
        const [less, more] = [
            without === inventory.worn ? asTheyAre : await measure(without),
            await measure(having),
        ];
        gains[id] = {
            1: more[1] / less[1] - 1,
            5: more[5] / less[5] - 1,
            survival: more.survival / less.survival - 1,
        };
    }
    return { kind, build, wears, damage: { 1: asTheyAre[1], 5: asTheyAre[5] }, gains };
}

const average = (values: readonly number[]): number =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

/** What many lives say about each affix. Those that nobody could wear are left out. */
export function summariseAffixes(content: Content, lives: readonly AffixLife[]): MeasuredAffix[] {
    /** What someone deals next to the average of those of the same class who want the same. */
    const compare = (life: AffixLife, enemies: EnemyCount) => {
        const alike = lives.filter(({ kind, build }) => kind === life.kind && build === life.build);
        return life.damage[enemies] / average(alike.map(({ damage }) => damage[enemies]));
    };
    const compared = lives.map((life) => ({ life, 1: compare(life, 1), 5: compare(life, 5) }));
    return Object.entries(content.affixes ?? {}).flatMap(([id, affix]) => {
        const gainsOf = (build: Build): AffixGain | undefined => {
            const all = lives.flatMap((life) =>
                life.build === build ? (life.gains[id] ?? []) : [],
            );
            if (all.length === 0) return undefined;
            const mean = (part: keyof AffixGain) => average(all.map((gain) => gain[part]));
            return { 1: mean(1), 5: mean(5), survival: mean('survival') };
        };
        const gains = Object.fromEntries(
            BUILD_NAMES.flatMap((build) => {
                const gain = gainsOf(build);
                return gain ? [[build, gain] as const] : [];
            }),
        );
        if (Object.keys(gains).length === 0) return [];
        const [having, lacking] = [true, false].map((wanted) =>
            compared.filter(({ life }) => life.wears.includes(id) === wanted),
        );
        const tell = (enemies: EnemyCount) =>
            average(having!.map((one) => one[enemies])) /
                average(lacking!.map((one) => one[enemies])) -
            1;
        return [
            {
                ...{ id, name: affix.name, value: getMiddleValue(affix, AFFIX_LEVEL) ?? 0, gains },
                wornBy: having!.length / lives.length,
                ...(having!.length > 0 &&
                    lacking!.length > 0 && { havingIt: { 1: tell(1), 5: tell(5) } }),
            },
        ];
    });
}
