import type { DamageType, ItemTagDef } from '../sim/api.ts';
import type { WeaponKind } from './weaponKinds.ts';

/** What a weapon has without being given it, see `getWeaponTags`. */
export type WeaponTag =
    WeaponKind | 'melee' | 'ranged' | 'attack' | 'spell' | 'oneHanded' | 'twoHanded' | DamageType;

/**
 * Every tag that items can be given, in `ItemDef.tags`, for what several items have in common. What only one
 * unique has needs none, see `ItemDef.inherent`. None is called like one that weapons have anyway.
 */
export const itemTags = {
    singleWielding: {
        name: 'single-wielding',
        description: 'Wants the other hand empty.',
    },
    supporting: {
        name: 'supporting',
        description: 'For those who look after others.',
    },
} as const satisfies Record<string, ItemTagDef> & { [Tag in WeaponTag]?: never };

export type OwnTag = keyof typeof itemTags;

/** What skills and affixes can ask for, see `hasTag`. */
export type ItemTag = WeaponTag | OwnTag;
