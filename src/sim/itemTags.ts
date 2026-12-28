import type { ItemDef } from './items.ts';

// What an item is, in single words that skills and affixes can ask for.

/** What a tag of the items' own is called, and what it means. */
export interface ItemTagDef {
    /** In the middle of a sentence. */
    name: string;
    description: string;
}

type Tagged = Pick<ItemDef, 'tags' | 'weapon' | 'weakType' | 'fills'>;

/**
 * What a weapon has for being what it is: its kind, how it fights, what its skills grow with, how many
 * hands it takes, and the type that it deals on its own.
 */
export const getWeaponTags = ({
    weapon,
    weakType,
    fills = 1,
}: Pick<ItemDef, 'weapon' | 'weakType' | 'fills'>): string[] => {
    if (!weapon) return [];
    const { kind, fights, power } = weapon;
    return [
        ...[kind, ...(fights === 'mixed' ? ['melee', 'ranged'] : [fights]), power],
        fills > 1 ? 'twoHanded' : 'oneHanded',
        ...(weakType === undefined ? [] : [weakType]),
    ];
};

/** The tags of each definition, which never changes, as they are asked for all the time. */
const known = new WeakMap<Tagged, readonly string[]>();

/** Every tag of an item: what follows from its definition, and those of its own. */
export function getItemTags(def: Tagged): readonly string[] {
    const tags = known.get(def) ?? [...getWeaponTags(def), ...(def.tags ?? [])];
    known.set(def, tags);
    return tags;
}

/** Whether an item has a tag, see `SkillDef.needs` and `AffixDef.rollsOn`. */
export const hasTag = (def: Tagged, tag: string): boolean => getItemTags(def).includes(tag);
