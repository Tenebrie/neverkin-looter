import type { Rarity } from '../sim/affixes.ts';
import { getRarity } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { Item } from '../sim/items.ts';

/** Which colour an item is in: that of its rarity, or that of everything one crafts with. */
export type ShownRarity = Rarity | 'crafting';

/** Also for something on the ground that clients don't know yet, see `UNKNOWN_KIND`. */
export const getShownRarity = (
    { items = {} }: Pick<Content, 'items'>,
    item: Pick<Item, 'kind' | 'affixes'>,
): ShownRarity => (items[item.kind]?.craft ? 'crafting' : getRarity(item));
