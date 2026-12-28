import { flyOn } from '../straightFlight.ts';
import type { Actor, SkillContext, Vec2 } from '../../sim/api.ts';
import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { costsSap } from '../treeSap.ts';
import { forBriar } from '../forestLook.ts';

const RANGE = 11;
const COST = 10;

/** Between two looks at what the spear touches. */
const STEP = 0.05;

const values = { damage: 0.55, speed: 32, width: 0.6, carry: 4, seconds: 0.25 };

async function impale(ctx: SkillContext<typeof values>, target: Actor, by: Vec2) {
    const { landed } = await ctx.damage(target, ctx.values.damage, { direct: true });
    if (!landed) return;
    ctx.give(target, 'impaled');
    if ('airborne' in target.buffs) {
        ctx.takeFrom(target, 'airborne');
        ctx.push(target, by, ctx.values.seconds);
        // Where they come down, as being carried further would tear them loose.
        await ctx.wait(ctx.values.seconds);
        ctx.give(target, 'pinned');
    }
}

const thrown = {
    name: 'Pinning Spear',
    icon: 'M11 1 L15 8 L12.7 8 L12.7 17 L9.3 17 L9.3 8 L7 8 Z M4 18 L18 18 L21 22 L1 22 Z',
    ...forBriar('secondary'),
    vfx: { cast: 'spear', pose: 'toss' },

    scales: { damage: 'spell' },
    windup: 0.3,
    recovery: 0.32,
    moveFactor: CAST_PACE,
    area: { range: RANGE, arc: toRadians(8) },
    values,
    ...costsSap(COST, { hue: 6, light: 0.02 }),
    outlivesUser: true,
    async execute(ctx: SkillContext<typeof values>) {
        const { damage, speed, width, carry } = ctx.values;
        const { facing } = ctx.user;
        const start = { ...ctx.user.position };
        const met = new Set<number>();
        const hits: Promise<void>[] = [];
        /** Where it last looked. Nowhere at first, so that it meets nobody behind her. */
        let from: Vec2 | undefined;
        for (let flown = width; flown <= RANGE; flown = flyOn(flown, speed * STEP, RANGE)) {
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
                hits.push(impale(ctx, target, toVector(facing, carry)));
            }
            await ctx.wait(STEP);
        }
        await Promise.all(hits);
    },
} as const;

const describe = (damage: number, more = '') =>
    `Throw an ethereal spear through everyone in a line for ${damage} damage, which leaves them Impaled.\nAirborne enemies are carried along and Pinned.${more}\nCosts ${COST} [[Tree Sap]].`;

/** With a spear in hand, which adds what it deals. */
export const pinningSpear = definePlayerSkill({
    ...thrown,
    description: ({ damage }) => describe(damage),
    needs: 'spear',
    adds: { damage: { attack: 0.7 } },
    variations: ['conjuredSpear'],
});

/** The same with any other weapon, or none. */
export const conjuredSpear = definePlayerSkill({
    ...thrown,
    description: ({ damage }) =>
        describe(damage, ' With a spear equipped, it also grows with your attack damage.'),
});
