import type { EntityDef } from '../../sim/api.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';

/** Fills the `riftGate` in town while a rift is open, and leads into it. */
export const portal: EntityDef = {
    model: {
        name: 'portal',
        // As the town around it, and so as its gate.
        scale: 1.2,
        color: BLOOM_THEME.main,
        light: { color: BLOOM_THEME.main, intensity: 50, range: 11 },
    },
    reach: 1.3,
    touch: (ctx) => ctx.enterRift(),
};
