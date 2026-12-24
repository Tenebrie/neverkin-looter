import type { AffixDef } from '../sim/affixes.ts';
import { alterDef, listAffixesFor, RARITIES } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { getItemTags } from '../sim/itemTags.ts';

/** An affix that a kind of item can have. */
export interface ReachableAffix {
    id: string;
    affix: AffixDef;
    /** Those that have to alter the item first, by id. None for most. */
    through: readonly string[];
}

/** What a kind of item can have and be, once affixes alter it. */
export interface Reach {
    affixes: readonly ReachableAffix[];
    /** Every tag that it has, or that some affix can give it. */
    tags: ReadonlySet<string>;
}

type Affixes = Pick<Content, 'affixes'>;
const known = new WeakMap<Affixes, Map<ItemDef, Reach>>();

/** Follows every way in which affixes can alter an item, the shortest first. */
function findReach(content: Affixes, def: ItemDef): Reach {
    const found = new Map<string, ReachableAffix>();
    const tags = new Set<string>();
    const seen = new Set<string>();
    const open: { def: ItemDef; through: string[]; families: string[] }[] = [
        { def, through: [], families: [] },
    ];
    for (const { def: altered, through, families } of open) {
        const its = getItemTags(altered);
        // Another way to what it is already leads nowhere new.
        const key = its.toSorted().join(' ');
        if (seen.has(key)) continue;
        seen.add(key);
        for (const tag of its) tags.add(tag);
        for (const [id, affix] of listAffixesFor(content, altered)) {
            if (families.includes(affix.family)) continue;
            if (!found.has(id)) found.set(id, { id, affix, through });
            if (affix.alters && through.length < RARITIES.legendary.ofEach)
                open.push({
                    def: alterDef(altered, affix),
                    through: [...through, id],
                    families: [...families, affix.family],
                });
        }
    }
    return { affixes: [...found.values()], tags };
}

export function getReach(content: Affixes, def: ItemDef): Reach {
    const byDef = known.get(content) ?? new Map<ItemDef, Reach>();
    known.set(content, byDef);
    const reach = byDef.get(def) ?? findReach(content, def);
    byDef.set(def, reach);
    return reach;
}
