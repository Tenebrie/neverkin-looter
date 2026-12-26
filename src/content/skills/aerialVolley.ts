import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { flyToFirst } from '../straightFlight.ts';
import { gainSap } from '../treeSap.ts';
import { everyThirdIs, FINISH, STRIKE } from './aerialSlam.ts';
import { forBriar } from '../forestLook.ts';

/** Seconds that a thorn flies to the end of its range, as the `thorn` and `shot` effects draw it. */
export const THORN_FLIGHT = 0.35;
// A thorn on its way, and the leaves it left behind.
export const THORN_ICON =
    'M22.5 1.5 L15.5 14 Q13 14.5 11.5 12.5 Q9.5 11 10 8.5 Z M9.5 11 Q9 4.5 2 5 Q3 11.5 9.5 11 Z M13 14.5 Q19.5 15 19 22 Q12.5 21 13 14.5 Z M10 13 L11.2 14.2 L3.4 22 L2 20.6 Z';

/** What Aerial Slam is with a weapon that shoots. */
export const aerialVolley = definePlayerSkill({
    name: 'Aerial Volley',
    description: ({ damage, sap, beside }) =>
        `Shoot a thorn that deals ${damage} damage to the first enemy in its way, and ${Math.round(beside * 100)}% of that to others right next to them. Every third one bursts for ${Math.round((FINISH.damage / STRIKE.damage) * 100)}% of its damage, and throws everyone near it up and back: they are Airborne.\nHitting anyone gives ${sap} sap, or ${FINISH.sap / STRIKE.sap} times as much with the burst.`,
    icon: THORN_ICON,
    ...forBriar('basic'),
    vfx: { cast: 'shot', castLands: true, pose: 'quickShot', explosion: 'pop' },

    needs: 'ranged',
    scales: { damage: 'weapon' },
    adds: STRIKE.adds,
    windup: 0.26,
    recovery: 0.28,
    moveFactor: CAST_PACE,
    area: { range: 9, arc: toRadians(6) },
    values: { damage: STRIKE.damage, sap: STRIKE.sap, width: 0.3, beside: 0.5, radius: 1.2 },
    followUp: everyThirdIs('aerialVolleyFinish'),
    changeSelf: (self) => self.give('rhythm'),
    // Once it is on its way, it flies on without her.
    outlivesUser: true,
    async execute(ctx) {
        const { damage, sap, width, beside, radius } = ctx.values;
        const { target } = await flyToFirst(ctx, { damage, width, seconds: THORN_FLIGHT });
        if (!target) return;
        const { landed } = await ctx.damage(target, damage, { direct: true });
        gainSap(ctx, sap, [landed]);
        // Whoever was aimed at has had theirs.
        void ctx.explode(target, radius, damage * beside, { spares: target });
    },
});
