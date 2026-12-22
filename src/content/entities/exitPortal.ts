import type { EntityDef } from '../../sim/api.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';

/** Appears where the boss lived, and leads home. The Bloom has grown around it and holds it open. */
export const exitPortal: EntityDef = {
    model: {
        name: 'file',
        file: 'slackwater/bloomArch',
        color: BLOOM_THEME.main,
        light: { color: BLOOM_THEME.main, intensity: 50, range: 11 },
    },
    reach: 1.1,
    touch: (ctx) => ctx.goHome(),
};
