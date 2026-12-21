import type { Actor, BuffDef, SkillContext, Vec2 } from '../../sim/api.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { LEAF_THEME } from '../treeSap.ts';

const RANGE = 11;
const PIN_SECONDS = 5;
const IMPALE_SECONDS = 3;
const BLEED = { wear: 3, seconds: 7 };

/** Bleeding starts together with it, and goes on when it ends. */
export const pinned: BuffDef = {
    name: 'Pinned',
    description: 'Held by a spear. Getting away from it is slow.',
    theme: LEAF_THEME,
    vfx: { mark: 'pin' },
    seconds: PIN_SECONDS,
    moveFactor: 0.15,
    tether: 2.5,
};

export const impaled: BuffDef = {
    name: 'Impaled',
    description: 'Nailed to the ground.',
    theme: LEAF_THEME,
    vfx: { mark: 'pin' },
    seconds: IMPALE_SECONDS,
    moveFactor: 0,
};

export const bleeding: BuffDef = {
    name: 'Bleeding',
    description: 'Losing health.',
    theme: { hot: 0xff8a7a, main: 0xb01424, deep: 0x3a0408 },
    vfx: { mark: 'drops' },
    seconds: BLEED.seconds,
    wear: BLEED.wear,
    maxStacks: 3,
};

/** Between two looks at what the spear touches. */
const STEP = 0.05;

const values = { damage: 1.35, speed: 32, width: 0.6, carry: 5, seconds: 0.3 };

async function pin(ctx: SkillContext<typeof values>, target: Actor, by: Vec2) {
    const { landed } = await ctx.damage(target, ctx.values.damage, { direct: true });
    if (!landed) return;
    if ('airborne' in target.buffs) {
        ctx.takeFrom(target, 'airborne');
        ctx.push(target, by, ctx.values.seconds);
        ctx.give(target, 'impaled');
    } else {
        ctx.give(target, 'pinned');
    }
    ctx.give(target, 'bleeding');
}

/** Holds everyone in a line. Whoever it catches in the air is carried along. */
export const pinningSpear = definePlayerSkill({
    name: 'Pinning Spear',
    description: ({ damage }) =>
        `Throw a magic spear through everyone in a line for ${damage} damage. It pins them down for up to ${PIN_SECONDS} s, until they struggle free, and they bleed for ${BLEED.wear * BLEED.seconds} over ${BLEED.seconds} s. Enemies in the air are carried away, and can't move at all for ${IMPALE_SECONDS} s.`,
    icon: 'M11 1 L15 8 L12.7 8 L12.7 17 L9.3 17 L9.3 8 L7 8 Z M4 18 L18 18 L21 22 L1 22 Z',
    theme: LEAF_THEME,
    vfx: { cast: 'spear', pose: 'toss' },

    lane: 'spell',
    scales: { damage: 'spell' },
    windup: 0.22,
    recovery: 0.3,
    cooldown: 5,
    charges: 3,
    moveFactor: 0.6,
    area: { range: RANGE, arc: toRadians(8) },
    values,
    outlivesUser: true,
    async execute(ctx) {
        const { speed, width, carry } = ctx.values;
        const { facing } = ctx.user;
        const start = { ...ctx.user.position };
        const met = new Set<number>();
        const hits: Promise<void>[] = [];
        for (let flown = width; flown <= RANGE; flown += speed * STEP) {
            const way = toVector(facing, flown);
            for (const target of ctx.opponents({ x: start.x + way.x, y: start.y + way.y }, width)) {
                if (met.has(target.id)) continue;
                met.add(target.id);
                hits.push(pin(ctx, target, toVector(facing, carry)));
            }
            await ctx.wait(STEP);
        }
        await Promise.all(hits);
    },
});
