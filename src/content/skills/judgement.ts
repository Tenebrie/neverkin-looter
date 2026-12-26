import type { BuffDef } from '../../sim/api.ts';
import { toRadians, definePlayerSkill, CAST_PACE } from '../defineSkill.ts';
import { limitThrow } from '../limitThrow.ts';
import { pullOutCards } from '../tarotCards.ts';
import { VERDICT, VERDICT_THEME } from './verdict.ts';

const SECONDS = 6;

/** Not a condition itself, so that it is a mark for one, however many share their conditions. */
export const judged: BuffDef = {
    name: 'Judged',
    icon: 'M8.14 6.17 L17.33 15.36 L21.86 10.83 L12.67 1.64 Z M11.68 9.7 L3.47 17.9 L5.6 20.03 L13.8 11.82 Z',
    description: `Explodes on death or after ${SECONDS} s, together with every card that hit it meanwhile.`,
    theme: VERDICT_THEME,
    vfx: { mark: 'verdict' },
    seconds: SECONDS,
    burstsInto: 'verdict',
};

/** Marks one enemy, which explodes sooner or later. */
export const judgement = definePlayerSkill({
    name: 'Judgement',
    description: ({ damage, blast }) =>
        `Deal ${damage} damage to the enemy closest to the cursor. It is Judged, and will explode for ${blast} damage.\nCards that hit it meanwhile stick to it, and all go off once more with it.`,
    icon: 'M11 2 L13 2 L13 5 L20 6.5 L23 14 A4 4 0 0 1 15 14 L18 8 L13 7 L13 19 L17 21 L7 21 L11 19 L11 7 L6 8 L9 14 A4 4 0 0 1 1 14 L4 6.5 L11 5 Z',
    theme: VERDICT_THEME,
    vfx: { cast: 'throw', pose: 'deal' },
    category: 'offense',

    scales: { damage: 'spell', blast: 'spell' },
    windup: 0.15,
    recovery: 0.3,
    cooldown: 8,
    moveFactor: CAST_PACE,
    area: { range: 1, arc: toRadians(60) },
    values: { damage: 1.05, blast: VERDICT.blast, maxThrow: 11, search: 4 },
    outlivesUser: true,
    async execute(ctx) {
        const { damage, maxThrow, search } = ctx.values;
        const [target] = ctx.opponents(limitThrow(ctx, maxThrow), search, {
            hits: { by: 'projectile', damage, pierces: false },
        });
        if (!target) return;
        const { landed } = await ctx.damage(target, damage, { direct: true });
        if (!landed) return;
        pullOutCards(ctx, target);
        ctx.give(target, 'judged');
    },
});
