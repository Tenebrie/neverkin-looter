import type { BuffDef } from '../../sim/api.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { LEAF_PALETTE } from '../treeSap.ts';

const PIN_SECONDS = 5;
const IMPALE_SECONDS = 3;
const BLEED = { wear: 3, seconds: 7 };

/** Bleeding starts together with it, and goes on when it ends. */
export const pinned: BuffDef = {
    name: 'Pinned',
    description: 'Held by a spear. Getting away from it is slow.',
    look: { palette: LEAF_PALETTE, mark: 'pin' },
    seconds: PIN_SECONDS,
    moveFactor: 0.15,
    tether: 2.5,
};

export const impaled: BuffDef = {
    name: 'Impaled',
    description: 'Nailed to the ground.',
    look: { palette: LEAF_PALETTE, mark: 'pin' },
    seconds: IMPALE_SECONDS,
    moveFactor: 0,
};

export const bleeding: BuffDef = {
    name: 'Bleeding',
    description: 'Losing health.',
    look: { palette: { hot: 0xff8a7a, main: 0xb01424, deep: 0x3a0408 }, mark: 'drops' },
    seconds: BLEED.seconds,
    wear: BLEED.wear,
    maxStacks: 3,
};

/** Holds everyone in a line. Whoever it catches in the air is carried along. */
export const pinningSpear = definePlayerSkill({
    name: 'Pinning Spear',
    description: ({ damage }) =>
        `Throw a magic spear through everyone in a line for ${damage} damage. It pins them down for up to ${PIN_SECONDS} s, until they struggle free, and they bleed for ${BLEED.wear * BLEED.seconds} over ${BLEED.seconds} s. Enemies in the air are carried away, and can't move at all for ${IMPALE_SECONDS} s.`,
    icon: 'M11 1 L15 8 L12.7 8 L12.7 17 L9.3 17 L9.3 8 L7 8 Z M4 18 L18 18 L21 22 L1 22 Z',
    look: { palette: LEAF_PALETTE, cast: 'spear' },

    windup: 0.12,
    recovery: 0.28,
    cooldown: 5,
    charges: 3,
    moveFactor: 0.6,
    area: { range: 11, arc: toRadians(8) },
    values: { damage: 8, carry: 5, seconds: 0.3 },
    async execute(ctx) {
        const { damage, carry, seconds } = ctx.values;
        const by = toVector(ctx.user.facing, carry);
        await Promise.all(
            ctx.targets().map(async (target) => {
                const { landed } = await ctx.damage(target, damage);
                if (!landed) return;
                if ('airborne' in target.buffs) {
                    ctx.takeFrom(target, 'airborne');
                    ctx.push(target, by, seconds);
                    ctx.give(target, 'impaled');
                } else {
                    ctx.give(target, 'pinned');
                }
                ctx.give(target, 'bleeding');
            }),
        );
    },
});
