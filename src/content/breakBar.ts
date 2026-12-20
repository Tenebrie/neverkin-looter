import type { BuffDef } from '../sim/api.ts';

/** What someone too heavy to be pushed gets once enough pushes have worn them down. */
export const broken: BuffDef = {
    name: 'Broken',
    description: 'Does nothing, and takes more damage.',
    look: { palette: { hot: 0xfff6d0, main: 0xffc23a, deep: 0x7a4a08 }, mark: 'stars' },
    seconds: 4,
    stuns: true,
    damageTaken: 1.5,
};
