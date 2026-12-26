import type { BuffDef } from '../sim/api.ts';

// What stands in the way of those who can't stop, and what comes of it. Whoever is in the way and whoever runs into
// them know only of these, and not of each other.

/** For this long it is where nothing was before, so whoever rolls into it falls over. */
export const IN_THE_WAY_SECONDS = 1.5;
export const inTheWay: BuffDef = { seconds: IN_THE_WAY_SECONDS };

/** Fell over, and needs a moment to get up again. */
export const toppled: BuffDef = {
    name: 'Toppled',
    icon: 'M3 4 L6 4 L8 13 L19 13 L21 6 L8.5 6 L8 4.2 L22.5 4.2 L22.5 6 L20.4 15 L7 15 L4.8 6 L3 6 Z M9 16.5 A2.6 2.6 0 1 0 9.01 16.5 Z M18 16.5 A2.6 2.6 0 1 0 18.01 16.5 Z',
    description: 'Has fallen over, and can do nothing until it is back on its feet.',
    theme: { hot: 0xfff6d0, main: 0xffc23a, deep: 0x7a4a08 },
    vfx: { mark: 'stars', body: 'toppled' },
    seconds: 2,
    stuns: true,
};
