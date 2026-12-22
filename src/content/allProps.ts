import type { PropDef } from '../sim/api.ts';
import { slackwaterProps } from './slackwaterProps.ts';

const TORCH_RANGE = 13;

/** Static scenery. Some of it is in the way, and the rest is only pretty. */
export const props = {
    bonfire: {
        solid: 0.9,
        model: {
            name: 'bonfire',
            color: 0xff8a30,
            light: { color: 0xff8a40, intensity: 80, range: 15 },
        },
    },
    log: { solid: 0.5, model: { name: 'log', color: 0x6b4a34 } },
    tent: { solid: 1.6, model: { name: 'tent', color: 0x3f7f86 } },
    stall: { solid: 1.3, model: { name: 'stall', color: 0xc4553f } },
    crate: { solid: 0.6, model: { name: 'crate', color: 0x8a6440 } },
    lantern: {
        solid: 0.25,
        model: {
            name: 'lantern',
            color: 0xffc36a,
            light: { color: 0xffb860, intensity: 20, range: 8 },
        },
    },
    tree: { solid: 0.5, model: { name: 'tree', color: 0x2f7d5c } },
    mushrooms: {
        model: {
            name: 'mushrooms',
            color: 0x46e0c0,
            light: { color: 0x46e0c0, intensity: 8, range: 6 },
        },
    },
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
