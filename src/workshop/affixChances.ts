import type { Rarity } from '../sim/affixes.ts';
import { getRollRange, listAffixesFor, openFor, rollItem } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { getItemDef } from '../sim/items.ts';
import { getItemTags } from '../sim/itemTags.ts';
import { createRng } from '../sim/rng.ts';

/** Enough to be right within about one percent. */
const ROLLS = 5000;

const known = new Map<string, ReadonlyMap<string, number>>();
/** Further ones are for items and levels that nobody looks at any more. */
const MOST_KNOWN = 200;

/**
 * How many of all items of a kind, level and rarity have each affix, from 0 to 1. Counted from items
 * that the simulation rolls, so that it is right whatever its rules are. Always the same for the same.
 */
export function countAffixChances(
    content: Content,
    kind: string,
    level: number,
    rarity: Rarity,
): ReadonlyMap<string, number> {
    // Only what decides which affixes roll, so that other edits don't count anew.
    const def = getItemDef(content, kind);
    const pool = listAffixesFor(content, def).filter(([, affix]) => getRollRange(affix, level));
    // What alters the item opens others to it, by what they ask for and what it is.
    const isAltered = pool.some(([, { alters }]) => alters);
    const all = isAltered
        ? Object.entries(content.affixes ?? {}).filter(([, affix]) => getRollRange(affix, level))
        : pool;
    const key = JSON.stringify([
        rarity,
        all.map(([id, affix]) => {
            const { kind, family, guaranteed, alters, shelved, rollsOn } = affix;
            return [id, kind, family, guaranteed, ...(isAltered ? [alters, shelved, rollsOn] : [])];
        }),
        isAltered && [def.wornOn, getItemTags(def)],
    ]);
    const found = known.get(key);
    if (found) return found;
    const counts = new Map<string, number>();
    const rng = createRng(1);
    const opened = openFor(content);
    for (let roll = 0; roll < ROLLS; roll++)
        for (const { id } of rollItem(opened, kind, level, rarity, rng).affixes ?? [])
            counts.set(id, (counts.get(id) ?? 0) + 1);
    const chances = new Map([...counts].map(([id, count]) => [id, count / ROLLS]));
    if (known.size >= MOST_KNOWN) known.clear();
    known.set(key, chances);
    return chances;
}
