import type { BodyDef, ItemDef, SlotDef } from '../sim/api.ts';

/** What can be worn, and so what a slot can take. */
export type Wearable =
    'head' | 'torso' | 'waist' | 'legs' | 'hands' | 'feet' | 'hooves' | 'back' | 'weapon';

/** What goes in either hand is called, or in both at once, see `SlotDef.itemNames`. */
export const WEAPON_NAMES = ['One-Handed Weapon', 'Two-Handed Weapon'];

/** Defines a kind of item. */
export const defineItem = (def: ItemDef & { wornOn: Wearable | readonly Wearable[] }) => def;

/** Defines a body, and so what its owner can wear. */
export const defineBody = (def: BodyDef & { slots: readonly (SlotDef & { takes: Wearable })[] }) =>
    def;
