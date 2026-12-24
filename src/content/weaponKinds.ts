/** Every kind of weapon, and what it is called in the middle of a sentence. */
export const weaponKinds = {
    sword: 'sword',
    rapier: 'rapier',
    spear: 'spear',
    needle: 'needle',
    handgun: 'handgun',
    staff: 'staff',
    tarotDeck: 'tarot deck',
} as const;

export type WeaponKind = keyof typeof weaponKinds;

/** What a weapon can be beside its kind. Single-wielding ones want the other hand empty. */
export type WeaponTrait = 'singleWielding';

/** What skills and affixes can need of a weapon, see `hasTag`. */
export type WeaponTag = WeaponKind | WeaponTrait | 'melee' | 'ranged' | 'attack' | 'spell';
