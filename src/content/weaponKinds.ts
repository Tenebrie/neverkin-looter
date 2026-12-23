/** Every kind of weapon, and what it is called in the middle of a sentence. */
export const weaponKinds = {
    sword: 'sword',
    spear: 'spear',
    axe: 'axe',
    knife: 'knife',
    needle: 'needle',
    handgun: 'handgun',
    staff: 'staff',
    tarotDeck: 'tarot deck',
} as const;

export type WeaponKind = keyof typeof weaponKinds;

/** What a skill can need of a weapon, see `SkillDef.needs`. */
export type WeaponTag = WeaponKind | 'melee' | 'ranged';
