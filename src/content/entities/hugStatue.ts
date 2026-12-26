import type { EntityDef } from '../../sim/api.ts';

const pink = { hot: 0xffe6f0, main: 0xff5c9a, deep: 0xa01850 };

/** The town was meant to be a hub zone. A typo made it a hug zone. */
export const hugStatue: EntityDef = {
    model: {
        name: 'statue',
        color: pink.main,
        light: { color: pink.main, intensity: 16, range: 8 },
    },
    vfx: { use: { style: 'hearts', theme: pink, radius: 1.4 } },
    solid: 1.3,
    isTall: true,
    reach: 2.8,
    prompt: () => 'Hug',
    interact() {},
};
