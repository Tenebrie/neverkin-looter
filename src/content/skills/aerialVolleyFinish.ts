import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { flyToFirst } from '../straightFlight.ts';
import { gainSap } from '../treeSap.ts';
import { FINISH } from './aerialSlam.ts';
import { THORN_FLIGHT, THORN_ICON } from './aerialVolley.ts';
import { forBriar } from '../forestLook.ts';

/** Every third shot of Aerial Volley. It bursts at whoever it meets, or at the end of its way. */
export const aerialVolleyFinish = definePlayerSkill({
    name: 'Aerial Volley',
    description: ({ damage, sap }) =>
        `Shoot a thorn that bursts for ${damage} damage. Enemies hit are Knocked Back and Airborne. Hitting anyone gives ${sap} sap.`,
    icon: THORN_ICON,
    ...forBriar('basic'),
    vfx: { cast: 'shot', castLands: true, pose: 'powerShot', explosion: 'airburst' },

    needs: 'ranged',
    scales: { damage: 'weapon' },
    adds: { damage: { spell: 0.25 }, sap: { spell: 0.018 } },
    windup: 0.44,
    recovery: 0.4,
    moveFactor: CAST_PACE,
    area: { range: 9, arc: toRadians(6) },
    values: {
        ...{ damage: FINISH.damage, sap: FINISH.sap },
        ...{ width: 0.3, radius: 2.2, push: 1.5, seconds: 0.35 },
    },
    changeSelf: (self) => self.take('rhythm'),
    outlivesUser: true,
    async execute(ctx) {
        const { damage, sap, width, radius, push, seconds } = ctx.values;
        const by = toVector(ctx.user.facing, push);
        // The burst is what hits, also an ally it was aimed at.
        const { at } = await flyToFirst(ctx, { damage: 0, width, seconds: THORN_FLIGHT });
        const hits = (await ctx.explode(at, radius, damage)).map(({ target, landed }) => {
            if (!landed) return false;
            ctx.push(target, by, seconds);
            ctx.give(target, 'airborne');
            return true;
        });
        gainSap(ctx, sap, hits);
    },
});
