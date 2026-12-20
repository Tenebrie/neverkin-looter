import type { EntityDef } from '../../sim/api.ts';

/** Stands in the town while a rift is open, and leads into it. */
export const portal: EntityDef = {
    model: {
        name: 'portal',
        color: 0x9a4dff,
        light: { color: 0x9a4dff, intensity: 50, range: 11 },
    },
    reach: 1.1,
    touch: (ctx) => ctx.enterRift(),
};
