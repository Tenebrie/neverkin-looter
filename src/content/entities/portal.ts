import type { EntityDef } from '../../sim/api.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { TOWN_SCALE } from '../townScale.ts';

/** Fills the `riftGate` in town while a rift is open, and leads into it. */
export const portal: EntityDef = {
    model: {
        name: 'portal',
        // As the town around it, and so as its gate.
        scale: TOWN_SCALE,
        color: BLOOM_THEME.main,
        light: { color: BLOOM_THEME.main, intensity: 50, range: 11 },
    },
    reach: 1.1 * TOWN_SCALE,
    touch: (ctx) => ctx.enterRift(),
};
