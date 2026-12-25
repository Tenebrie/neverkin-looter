import type { WeaponKindDef } from '../sim/api.ts';

/** Every kind of weapon. */
export const weaponKinds = {
    sword: { name: 'sword', strikes: 'blade' },
    rapier: { name: 'rapier', strikes: 'point' },
    spear: { name: 'spear', strikes: 'point' },
    needle: { name: 'needle', strikes: 'point' },
    handgun: { name: 'handgun', strikes: 'shot' },
    staff: { name: 'staff', strikes: 'magic' },
    // Cards cut the air with their edges. What they set off is up to the skill.
    tarotDeck: { name: 'tarot deck', strikes: 'blade' },
} as const satisfies Record<string, WeaponKindDef>;

export type WeaponKind = keyof typeof weaponKinds;
