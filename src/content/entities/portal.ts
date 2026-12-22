import type { EntityDef } from '../../sim/api.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';

/** Fills the `riftGate` in town while a rift is open, and leads into it. */
export const portal: EntityDef = {
    model: {
        name: 'portal',
        color: BLOOM_THEME.main,
        light: { color: BLOOM_THEME.main, intensity: 50, range: 11 },
    },
    reach: 1.1,
    touch: (ctx) => ctx.enterRift(),
};
