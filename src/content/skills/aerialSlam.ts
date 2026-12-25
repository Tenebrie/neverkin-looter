import type { BuffDef } from '../../sim/api.ts';
import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { gainSap } from '../treeSap.ts';
import { forBriar } from '../forestLook.ts';

const STRIKES = 2;
/** What Aerial Slam and Aerial Volley have in common, for each hit but the third. */
export const STRIKE = {
    damage: 1.15,
    sap: 5,
    adds: { damage: { spell: 0.35 }, sap: { spell: 0.02 } },
} as const;
/** What the third one deals and brings. */
export const FINISH = { damage: 1.95, sap: 10 } as const;

export const SPEAR_ICON = 'M2 20.5 L14 8.5 L12.5 7 L22 2 L17 11.5 L15.5 10 L3.5 22 Z';

/** How many strikes or shots she has made in a row. Hidden, as her weapon already shows it. */
export const rhythm: BuffDef = { seconds: 1.6, maxStacks: STRIKES };
export const everyThirdIs = (skill: string) => ({ skill, buff: 'rhythm', stacks: STRIKES });

/** Two quick strikes, and then a slam that throws everyone up. */
export const aerialSlam = definePlayerSkill({
    name: 'Aerial Slam',
    description: ({ damage, sap }) =>
        `Strike for ${damage} damage. Every third strike is a slam that deals ${Math.round((FINISH.damage / STRIKE.damage) * 100)}% of that around where it lands, and throws enemies up: they are Airborne.\nHitting anyone gives ${sap} sap, or ${FINISH.sap / STRIKE.sap} times as much with the slam.`,
    icon: SPEAR_ICON,
    ...forBriar('basic'),
    vfx: { cast: 'thrust', castFollows: true, pose: 'jab' },

    needs: 'melee',
    variations: ['aerialVolley'],
    scales: { damage: 'weapon' },
    adds: STRIKE.adds,
    windup: 0.26,
    recovery: 0.28,
    moveFactor: CAST_PACE,
    area: { range: 4.4, arc: toRadians(34) },
    values: { damage: STRIKE.damage, sap: STRIKE.sap, push: 0.3, seconds: 0.08 },
    followUp: everyThirdIs('aerialSlamFinish'),
    changeSelf: (self) => self.give('rhythm'),
    async execute(ctx) {
        const { damage, sap, push, seconds } = ctx.values;
        const by = toVector(ctx.user.facing, push);
        const hits = await Promise.all(
            ctx.targets({ by: 'body', damage }).map(async (target) => {
                const { landed } = await ctx.damage(target, damage);
                if (landed) ctx.push(target, by, seconds, { interrupts: false });
                return landed;
            }),
        );
        gainSap(ctx, sap, hits);
    },
});
