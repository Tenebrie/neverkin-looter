import type { PropDef } from '../sim/api.ts';
import { slackwaterProps } from './slackwaterProps.ts';

const TORCH_RANGE = 13;

/** Static scenery. Some of it is in the way, and the rest is only pretty. */
export const props = {
    pillar: { solid: 0.85, model: { name: 'pillar', color: 0x6a6088 } },
    crystal: {
        solid: 0.5,
        model: {
            name: 'crystal',
            color: 0x8f5cff,
            light: { color: 0x8f5cff, intensity: 26, range: 9 },
        },
    },
    /** Stand where the way to the boss goes on. */
    wayTorch: {
        model: {
            name: 'torch',
            color: 0xffc930,
            light: { color: 0xffc930, intensity: 55, range: TORCH_RANGE },
        },
    },
    /** Stand where a side room is. */
    sideTorch: {
        model: {
            name: 'torch',
            color: 0x2f86ff,
            light: { color: 0x2f86ff, intensity: 70, range: TORCH_RANGE },
        },
    },
    rubble: { model: { name: 'rubble', color: 0x585070 } },
    ...slackwaterProps,
} satisfies Record<string, PropDef>;
