import type { AffixTier } from '../sim/affixes.ts';
import { getAffixDef, growValue } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { Item } from '../sim/items.ts';
import { describeAffix } from './statText.ts';

const AMOUNT = /([+-]?)(\d+(?:\.\d+)?)(%?)/g;

/** Two versions of a line as one, with a range where their numbers differ, such as `*+5–9%* might`. */
export function mergeLines(low: string, high: string): string {
    const others = [...high.matchAll(AMOUNT)];
    let index = 0;
    return low.replace(AMOUNT, (text, sign: string, amount: string, unit: string) => {
        const other = others[index++]?.[2];
        if (other === undefined || other === amount) return text;
        const [from, to] = Number(amount) < Number(other) ? [amount, other] : [other, amount];
        return `*${sign}${from}–${to}${unit}*`;
    });
}

/** The lines an affix would have on an item if it rolled from this tier, see `describeAffix`. */
export function describeRange(
    content: Content,
    item: Item,
    id: string,
    { min, max }: AffixTier,
): string[] {
    const def = getAffixDef(content, id);
    const read = (rolled: number) =>
        describeAffix(content, item, { id, value: growValue(def, rolled, item.level ?? 1) });
    const high = read(max);
    return read(min).map(({ text }, index) => mergeLines(text, high[index]?.text ?? text));
}
