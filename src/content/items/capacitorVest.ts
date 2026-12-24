import type { BuffDef } from '../../sim/api.ts';
import { defineItem } from '../defineItem.ts';

/** Stacks for every point that resistances take: about seven claws of a rimeling. */
const FILL = 12;
const DISCHARGE = 60;
const RADIUS = 4.5;
const STATIC = { hot: 0xffffff, main: 0xfff06a, deep: 0x8a7410 };

export const capacitor: BuffDef = {
    name: 'Capacitor',
    icon: 'M5 6 L19 6 L19 9 L5 9 Z M5 15 L19 15 L19 18 L5 18 Z M11 2 L13 2 L13 6 L11 6 Z M11 18 L13 18 L13 22 L11 22 Z',
    description: 'What your resistances took, stored up. It all comes out at once when full.',
    theme: STATIC,
    tile: 'meter',
    maxStacks: 100,
};

/** Rows of coils sewn into a padded vest. It gets heavier the more it takes. */
export const capacitorVest = defineItem({
    name: 'Capacitor Vest',
    wornOn: 'torso',
    shape: ['##', '##', '##'],
    // As a unique, among uniques.
    drop: 1,
    wornModel: { name: 'wiredVest', color: 0x5f6048, trim: 0x2c2c30 },
    icon:
        'M10 4 L18 4 Q24 12 30 4 L38 4 L46 12 L40 20 L40 46 L8 46 L8 20 L2 12 Z ' +
        'M15 24 L33 24 L33 28 L15 28 Z M15 32 L33 32 L33 36 L15 36 Z',
    image: {
        alt:
            'A padded sleeveless work vest seen from the front, as if worn by someone invisible. Quilted ' +
            'olive-grey fabric with rows of small copper coils and cylindrical capacitors sewn into the ' +
            'quilting, joined by short cables. The coils glow faintly electric yellow.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    stats: {
        armor: 3,
        fireResistance: 15,
        coldResistance: 15,
        staticResistance: 15,
        natureResistance: 15,
    },
    effect: 'Stores what your resistances take. When it is full, it discharges around you as the damage that filled it.',
    flavor: 'Issued to lineworkers after the Awakening, when the power lines started talking back.',
    ownBuffs: ['capacitor'],
    react: {
        absorbed(ctx, { type, amount }) {
            const { wearer } = ctx;
            ctx.give(wearer, 'capacitor', Math.max(1, Math.round(amount * FILL)));
            if (ctx.stacksOf(wearer, 'capacitor') < 100) return;
            ctx.take(wearer, 'capacitor');
            // Always lightning, in the colours of what filled it.
            ctx.explode(wearer.position, RADIUS, DISCHARGE, { [type]: 1 }, 'lightning');
        },
    },
});
