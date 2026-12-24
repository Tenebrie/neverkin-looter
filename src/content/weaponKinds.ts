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
