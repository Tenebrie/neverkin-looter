import type { BuffDef } from '../../sim/api.ts';
import { toRadians, definePlayerSkill } from '../defineSkill.ts';
import { limitThrow } from '../limitThrow.ts';

const SECONDS = 6;
const theme = { hot: 0xffffff, main: 0xffe27a, deep: 0x9a6a10 };

export const judged: BuffDef = {
    name: 'Judged',
    icon: 'M8.14 6.17 L17.33 15.36 L21.86 10.83 L12.67 1.64 Z M11.68 9.7 L3.47 17.9 L5.6 20.03 L13.8 11.82 Z',
    description: 'Explodes on death, or when its time is up.',
    theme,
    vfx: { mark: 'verdict' },
    seconds: SECONDS,
};

/** Marks one enemy, which explodes sooner or later. */
export const judgement = definePlayerSkill({
    name: 'Judgement',
    description: ({ damage, blast }) =>
        `Deal ${damage} damage to the enemy closest to the cursor, and pass judgement on it. When it dies, or after ${SECONDS} s, it explodes for ${blast} damage.`,
    icon: 'M11 2 L13 2 L13 5 L20 6.5 L23 14 A4 4 0 0 1 15 14 L18 8 L13 7 L13 19 L17 21 L7 21 L11 19 L11 7 L6 8 L9 14 A4 4 0 0 1 1 14 L4 6.5 L11 5 Z',
    theme,
    vfx: { cast: 'throw', pose: 'deal', explosion: 'burst' },

    lane: 'spell',
    scales: { damage: 'spell', blast: 'spell' },
    windup: 0.15,
    recovery: 0.3,
    cooldown: 8,
    moveFactor: 0.7,
    area: { range: 1, arc: toRadians(60) },
    values: { damage: 1.5, blast: 3.5, radius: 2.9, maxThrow: 11, search: 4 },
    outlivesUser: true,
    async execute(ctx) {
        const { damage, blast, radius, maxThrow, search } = ctx.values;
        const [target] = ctx.opponents(limitThrow(ctx, maxThrow), search);
        if (!target) return;
        const { landed } = await ctx.damage(target, damage, { direct: true });
        if (!landed) return;
        ctx.give(target, 'judged');
        await ctx.untilDeath(target, SECONDS);
        ctx.explode(target, radius, blast);
    },
});
