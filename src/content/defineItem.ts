import type { ClassBodyDef, FormDef, ItemDef, SlotDef } from '../sim/api.ts';
import type { skills } from './allSkills.ts';
import type { BaseStatLine } from './glossary.ts';
import type { OwnTag } from './itemTags.ts';
import type { FormName } from './allForms.ts';
import type { WeaponKind } from './weaponKinds.ts';

/** What can be worn, and so what a slot can take. */
export type Wearable =
    | 'head'
    | 'torso'
    | 'waist'
    | 'legs'
    | 'hands'
    | 'feet'
    | 'hooves'
    | 'back'
    | 'weapon'
    | 'talons';

/** What goes in either hand is called, or in both at once, see `SlotDef.itemNames`. */
export const WEAPON_NAMES = ['One-Handed Weapon', 'Two-Handed Weapon'];

/** What goes on the back of whoever has four legs, see `SlotDef.label`. */
export const BARDING = 'Barding';

/**
 * What items of the game are made of: only what our bodies wear, kinds of weapon and tags that the game
 * knows, and stats that have an icon.
 */
export type BaseItemDef = Omit<
    ItemDef,
    'wornOn' | 'stats' | 'weapon' | 'weakType' | 'tags' | 'turnsInto'
> & {
    wornOn: Wearable | readonly Wearable[];
    stats?: BaseStatLine;
    tags?: readonly OwnTag[];
    turnsInto?: FormName;
} & (WeaponPart | { weapon?: never; weakType?: never });

/** Every weapon says what it deals as long as nothing aligns its wearer. */
interface WeaponPart {
    weapon: NonNullable<ItemDef['weapon']> & { kind: WeaponKind };
    weakType: NonNullable<ItemDef['weakType']>;
}

/** Defines a kind of item. */
export const defineItem = (def: BaseItemDef) => def;

/** Defines a body: what its owner can wear, how they dodge, and what it is like to be in. */
export const defineBody = (
    def: ClassBodyDef & { dodge: keyof typeof skills } & {
        slots: readonly (SlotDef & { takes: Wearable })[];
    },
) => def;

/** Defines something that players can turn into. */
export const defineForm = (def: FormDef & { slots: readonly (SlotDef & { takes: Wearable })[] }) =>
    def;
