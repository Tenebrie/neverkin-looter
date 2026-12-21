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
    icon: 'M0.81 2.41 L8.43 12.4 L7.71 12.94 L8.2 13.58 L9.15 13.35 L9.26 16.79 L15.2 18.8 L14.83 12.54 L11.54 11.53 L12.01 10.67 L11.53 10.03 L10.81 10.58 L3.19 0.59 Z M3 19 L23 19 L23 22 L3 22 Z',
    description: 'Held by a spear. Getting away from it is slow.',
    theme: LEAF_THEME,
    vfx: { mark: 'pin' },
    seconds: PIN_SECONDS,
    moveFactor: 0.15,
    tether: 2.5,
};

export const impaled: BuffDef = {
    name: 'Impaled',
    icon: 'M10.5 0.5 L10.5 9.3 L9.6 9.3 L9.6 10.1 L10.5 10.5 L8.4 13.3 L12 18.5 L15.6 13.3 L13.5 10.5 L14.4 10.1 L14.4 9.3 L13.5 9.3 L13.5 0.5 Z M1 19.5 L23 19.5 L23 22.5 L1 22.5 Z M2.5 16.3 L7.5 16.6 L7 18.3 Z M21.5 16.3 L16.5 16.6 L17 18.3 Z M4.5 12 L8.6 15.4 L7.5 16.3 Z M19.5 12 L15.4 15.4 L16.5 16.3 Z',
    description: 'Nailed to the ground.',
    theme: LEAF_THEME,
    vfx: { mark: 'pin' },
    seconds: IMPALE_SECONDS,
    moveFactor: 0,
};

export const bleeding: BuffDef = {
    name: 'Bleeding',
    icon: 'M8.5 5 C8.5 5 2.34 12.04 2.34 15.56 A6.16 6.16 0 0 0 14.66 15.56 C14.66 12.04 8.5 5 8.5 5 Z M18.5 1.5 C18.5 1.5 15.35 5.1 15.35 6.9 A3.15 3.15 0 0 0 21.65 6.9 C21.65 5.1 18.5 1.5 18.5 1.5 Z M14.6 0.5 C14.6 0.5 12.64 2.74 12.64 3.86 A1.96 1.96 0 0 0 16.56 3.86 C16.56 2.74 14.6 0.5 14.6 0.5 Z',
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
