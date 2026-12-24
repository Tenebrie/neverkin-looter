import type { Vec2 } from '../../sim/api.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { LEAF_THEME, TAPPED, tapSap } from '../treeSap.ts';

/** Seconds that a thorn flies to the end of its range, as the `thorn` effect draws it. */
const FLIGHT = 0.35;
/** Between two looks at what the thorn touches. */
const STEP = 1 / 60;

/** What Thrust is with a weapon that shoots. Slower, and without a lunge, but from afar. */
export const thornShot = definePlayerSkill({
    name: 'Thorn Shot',
    description: ({ damage }) =>
        `Shoot a thorn that deals ${damage} damage to the first enemy in its way.\nHitting a Pinned or Immobilized enemy gives ${TAPPED} sap.`,
    // A thorn on its way, and the leaves it left behind.
    icon: 'M22.5 1.5 L15.5 14 Q13 14.5 11.5 12.5 Q9.5 11 10 8.5 Z M9.5 11 Q9 4.5 2 5 Q3 11.5 9.5 11 Z M13 14.5 Q19.5 15 19 22 Q12.5 21 13 14.5 Z M10 13 L11.2 14.2 L3.4 22 L2 20.6 Z',
    theme: LEAF_THEME,
    vfx: { cast: 'thorn', castLands: true, pose: 'quickShot' },

    needs: 'ranged',
    scales: { damage: 'weapon' },
    windup: 0.3,
    recovery: 0.32,
    moveFactor: 0.8,
    area: { range: 9, arc: toRadians(6) },
    values: { damage: 2.3, width: 0.3 },
    // Once it is on its way, it flies on without her.
    outlivesUser: true,
    async execute(ctx) {
        const { damage, width } = ctx.values;
        const { facing } = ctx.user;
        const start = { ...ctx.user.position };
        const step = (ctx.range / FLIGHT) * STEP;
        const hits = { by: 'projectile', damage, pierces: false } as const;
        /** Where it last looked. Nowhere at first, so that it meets nobody behind her. */
        let from: Vec2 | undefined;
        for (let flown = width; flown <= ctx.range; flown += step) {
            const way = toVector(facing, flown);
            const at = { x: start.x + way.x, y: start.y + way.y };
            const [target] = ctx.opponents(at, width, { from: from ?? at, hits });
            from = at;
            if (target) {
                const { landed } = await ctx.damage(target, damage, { direct: true });
                if (landed) tapSap(ctx, target);
                return;
            }
            await ctx.wait(STEP);
        }
    },
});
