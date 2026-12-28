import type { BuffDef } from '../sim/api.ts';

const DAMAGE_TAKEN = 1.5;

/** What someone heavy gets once enough pushes have worn them down. */
export const broken: BuffDef = {
    name: 'Broken',
    icon: 'M12 2 L20 5 L20 11 C20 16 16.5 19.5 12 22 C7.5 19.5 4 16 4 11 L4 5 Z M12 2 L10 7.5 L13 11 L10 15 L12 22 L11.8 15 L14.8 11 L11.8 7.5 Z',
    description: `Can do nothing, and takes ${Math.round((DAMAGE_TAKEN - 1) * 100)}% more damage`,
    theme: { hot: 0xfff6d0, main: 0xffc23a, deep: 0x7a4a08 },
    vfx: { mark: 'stars' },
    seconds: 4,
    stuns: true,
    damageTaken: DAMAGE_TAKEN,
};
