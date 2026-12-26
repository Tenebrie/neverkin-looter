import type { AffixDef } from '../../sim/affixes.ts';
import { canRollOn, getAlteredDef, listTiers } from '../../sim/affixes.ts';
import type { Content } from '../../sim/content.ts';
import type { Inventory } from '../../sim/inventory.ts';
import type { Item } from '../../sim/items.ts';
import type { Gain, MeasuredAffix } from '../measurements.ts';
import type { GearedLife, Measure } from './gearedLife.ts';
import { averageByBuild, compareGains, compareLives, TRIED_LEVEL } from './gearedLife.ts';

// What each affix is worth, in two ways. The first is the same player in the same fight with one of it and with
// none. The second compares those who happen to wear it with those who don't, which also counts whatever else
// the lucky ones have.

type Worn = Inventory['worn'];

/** Changes what someone wears item by item. Something in two slots stays one thing. */
function changeWorn(worn: Worn, change: (item: Item) => Item): Worn {
    const changed = new Map<number, Item>();
    for (const item of Object.values(worn))
        if (!changed.has(item.id)) changed.set(item.id, change(item));
    return Object.fromEntries(
        Object.entries(worn).map(([slot, item]) => [slot, changed.get(item.id) ?? item] as const),
    );
}

export const listAffixes = (worn: Worn): string[] => [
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

/** What one of each affix adds to someone, as a share. Those that nothing they wear can have are missing. */
export async function tryAffixes(
    content: Content,
    kind: string,
    worn: Worn,
    measure: Measure,
): Promise<Record<string, Gain>> {
    const asTheyAre = await measure(worn);
    const wears = listAffixes(worn);
    const gains: Record<string, Gain> = {};
    for (const [id, affix] of Object.entries(content.affixes ?? {})) {
        if (affix.shelved || (affix.onlyFor !== undefined && affix.onlyFor !== kind)) continue;
        const without = wears.includes(id) ? removeAffix(worn, id) : worn;
        const having = addAffix(content, without, id, TRIED_LEVEL);
        if (!having) continue;
        const less = without === worn ? asTheyAre : await measure(without);
        gains[id] = compareGains(await measure(having), less);
    }
    return gains;
}

/** What many lives say about each affix. Those that nobody could wear are left out. */
export function summariseAffixes(content: Content, lives: readonly GearedLife[]): MeasuredAffix[] {
    const compared = compareLives(lives);
    return Object.entries(content.affixes ?? {}).flatMap(([id, affix]) => {
        const gains = averageByBuild(
            lives.flatMap((life) => {
                const gain = life.gains.affixes[id];
                return gain ? [{ build: life.build, gain }] : [];
            }),
        );
        if (Object.keys(gains).length === 0) return [];
        const value = getMiddleValue(affix, TRIED_LEVEL) ?? 0;
        const worth = compared((life) => life.wears.affixes.includes(id));
        return [{ id, name: affix.name, value, gains, wornBy: worth.share, ...worth.having }];
    });
}
