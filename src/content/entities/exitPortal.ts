import type { EntityDef } from '../../sim/api.ts';

/** Appears where the boss lived, and leads home. */
export const exitPortal: EntityDef = {
    model: {
        name: 'portal',
        color: 0x3fa8ff,
        light: { color: 0x3fa8ff, intensity: 50, range: 11 },
    },
    reach: 1.1,
    touch: (ctx) => ctx.goHome(),
};
