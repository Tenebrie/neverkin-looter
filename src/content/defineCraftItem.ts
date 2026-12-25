import type { CraftDef, ItemDef } from '../sim/api.ts';

/** A key with a butterfly handle, which stands for all of them without a picture. */
const KEY_ICON =
    'M12 9 Q8 2 4 5 Q1 8 5 11 Q9 13 12 11 Q15 13 19 11 Q23 8 20 5 Q16 2 12 9 Z ' +
    'M10.5 12 L13.5 12 L13.5 22 L10.5 22 Z M6 6.5 A1.5 1.5 0 1 0 6 9.5 A1.5 1.5 0 1 0 6 6.5 Z ' +
    'M18 6.5 A1.5 1.5 0 1 0 18 9.5 A1.5 1.5 0 1 0 18 6.5 Z';

/** Defines something that is used up on other items. All of them fill one cell, stack and sell alike. */
export const defineCraftItem = ({
    weigh,
    drop,
    ...def
}: Pick<ItemDef, 'name' | 'effect' | 'flavor' | 'image'> &
    Pick<CraftDef, 'weigh' | 'drop'>): ItemDef & { wornOn: readonly [] } => ({
    ...def,
    icon: KEY_ICON,
    wornOn: [],
    shape: ['#'],
    craft: { weigh, drop, stack: 20, worth: 3 },
});
