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
    description: `Fills with what your resistances take. When full, it explodes around you for ${DISCHARGE} damage.`,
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
        alt: 'A padded sleeveless work vest. Quilted olive-grey fabric with rows of small copper coils and cylindrical capacitors sewn into the quilting, joined by short cables. The coils glow faintly electric yellow.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    // Whatever other resistances its wearer has fill it as well.
    stats: { armor: 3, staticResistance: 45 },
    effect: `Stores the damage your resistances take. When full, it explodes for ${DISCHARGE} damage of the type that filled it last.`,
    flavor: 'Issued to lineworkers after the Awakening, when the power lines started talking back',
    hint: 'Every hit you shrug off, it writes down',
    ownBuffs: ['capacitor'],
    react: {
        absorbed(ctx, { type, amount }) {
            const { self } = ctx;
            ctx.give(self, 'capacitor', Math.max(1, Math.round(amount * FILL)));
            if (ctx.stacksOf(self, 'capacitor') < 100) return;
            ctx.take(self, 'capacitor');
            // Always lightning, in the colours of what filled it.
            ctx.explode(self.position, RADIUS, DISCHARGE, { [type]: 1 }, 'lightning');
        },
    },
});
