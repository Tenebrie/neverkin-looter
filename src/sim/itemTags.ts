import type { ItemDef } from './items.ts';

// What an item is, in single words that skills and affixes can ask for.

/** What a tag of the items' own is called, and what it means. */
export interface ItemTagDef {
    /** In the middle of a sentence. */
    name: string;
    description: string;
}

type Tagged = Pick<ItemDef, 'tags' | 'weapon' | 'weakType'>;

/**
 * What a weapon has for being what it is: its kind, how it fights, what its skills grow with, and the
 * type that it deals on its own.
 */
export const getWeaponTags = ({
    weapon,
    weakType,
}: Pick<ItemDef, 'weapon' | 'weakType'>): string[] => {
    if (!weapon) return [];
    const { kind, fights, power } = weapon;
    return [
        ...[kind, ...(fights === 'mixed' ? ['melee', 'ranged'] : [fights]), power],
        ...(weakType === undefined ? [] : [weakType]),
    ];
};

/** Every tag of an item: what follows from its definition, and those of its own. */
export const getItemTags = (def: Tagged): string[] => [...getWeaponTags(def), ...(def.tags ?? [])];

/** Whether an item has a tag, see `SkillDef.needs` and `AffixDef.rollsOn`. */
export const hasTag = (def: Tagged, tag: string): boolean => getItemTags(def).includes(tag);
