import { toRadians, defineWarnedAttack } from '../defineSkill.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

/** Blasts the ground under everyone, several times in a row. Keep moving. */
export const eruption = defineWarnedAttack({
    theme: { hot: 0xffe0c0, main: 0xff4a2a, deep: 0x7a1408 },
    vfx: { pose: 'erupt', explosion: 'fire' },

    windup: 0.6,
    recovery: 2.4,
    // Counted from the first blast, so that it comes after anyone in between.
    cooldown: 5.5,
    moveFactor: 0.6,
    area: { range: 14, arc: toRadians(360) },
    hitsAllAround: true,
    values: {
        damage: getWarnedDamage(0.8, { ofBoss: true, times: 3 }),
        waves: 3,
        radius: 2,
        delay: 0.8,
    },
    dealsInAll: ({ damage, waves }) => damage * waves,
    async execute(ctx) {
        const { damage, waves, radius, delay } = ctx.values;
        for (let wave = 0; wave < waves; wave++) {
            const spots = ctx.targets().map(({ position }) => ({ ...position }));
            if (spots.length === 0) return;
            await Promise.all(spots.map((spot) => ctx.telegraph(spot, radius, delay)));
            for (const spot of spots) ctx.explode(spot, radius, damage);
        }
    },
});
