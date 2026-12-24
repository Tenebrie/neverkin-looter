import type { Actor, SkillContext, Vec2 } from '../../sim/api.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { LEAF_THEME } from '../treeSap.ts';

const RANGE = 11;

/** Between two looks at what the spear touches. */
const STEP = 0.05;

const values = { damage: 1.35, speed: 32, width: 0.6, carry: 5, seconds: 0.3, buildUp: 1 };

async function pin(ctx: SkillContext<typeof values>, target: Actor, by: Vec2) {
    const { landed } = await ctx.damage(target, ctx.values.damage, {
        direct: true,
        buildUp: ctx.values.buildUp,
    });
    if (!landed) return;
    if ('airborne' in target.buffs) {
        ctx.takeFrom(target, 'airborne');
        ctx.push(target, by, ctx.values.seconds);
        ctx.give(target, 'immobilized');
    } else {
        ctx.give(target, 'pinned');
    }
}

/** Holds everyone in a line. Whoever it catches in the air is carried along. */
export const pinningSpear = definePlayerSkill({
    name: 'Pinning Spear',
    description: ({ damage, buildUp }) =>
        `Throw a piercing spear dealing ${damage} damage and applying ${buildUp * 100}% increased [[status effect buildup|Buildup]]. Enemies hit are Pinned.\nAirborne enemies are instead Knocked Back and Immobilized.`,
    icon: 'M11 1 L15 8 L12.7 8 L12.7 17 L9.3 17 L9.3 8 L7 8 Z M4 18 L18 18 L21 22 L1 22 Z',
    theme: LEAF_THEME,
    vfx: { cast: 'spear', pose: 'toss' },

    scales: { damage: 'spell' },
    windup: 0.34,
    recovery: 0.36,
    cooldown: { seconds: 5, charges: 3 },
    moveFactor: 0.6,
    area: { range: RANGE, arc: toRadians(8) },
    values,
    outlivesUser: true,
    async execute(ctx) {
        const { damage, speed, width, carry } = ctx.values;
        const { facing } = ctx.user;
        const start = { ...ctx.user.position };
        const met = new Set<number>();
        const hits: Promise<void>[] = [];
        /** Where it last looked. Nowhere at first, so that it meets nobody behind her. */
        let from: Vec2 | undefined;
        for (let flown = width; flown <= RANGE; flown += speed * STEP) {
            const way = toVector(facing, flown);
            const at = { x: start.x + way.x, y: start.y + way.y };
            const inTheWay = ctx.opponents(at, width, {
                from: from ?? at,
                hits: { by: 'projectile', damage, pierces: true },
            });
            from = at;
            for (const target of inTheWay) {
                if (met.has(target.id)) continue;
                met.add(target.id);
                hits.push(pin(ctx, target, toVector(facing, carry)));
            }
            await ctx.wait(STEP);
        }
        await Promise.all(hits);
    },
});
