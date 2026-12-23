import type { ClassBodyDef, ItemDef, SlotDef } from '../sim/api.ts';
import type { BaseStatLine } from './glossary.ts';

/** What can be worn, and so what a slot can take. */
export type Wearable =
    'head' | 'torso' | 'waist' | 'legs' | 'hands' | 'feet' | 'hooves' | 'back' | 'weapon';

/** What goes in either hand is called, or in both at once, see `SlotDef.itemNames`. */
export const WEAPON_NAMES = ['One-Handed Weapon', 'Two-Handed Weapon'];

/** What items of the game are made of: only what our bodies wear, and stats that have an icon. */
type BaseItemDef = Omit<ItemDef, 'wornOn' | 'stats'> & {
    wornOn: Wearable | readonly Wearable[];
    stats?: BaseStatLine;
};

/** Defines a kind of item. */
export const defineItem = (def: BaseItemDef) => def;

/** Defines a body: what its owner can wear, and what it is like to be in. */
export const defineBody = (
    def: ClassBodyDef & { slots: readonly (SlotDef & { takes: Wearable })[] },
) => def;
