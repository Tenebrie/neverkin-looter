import { defineMonsterSkill, toRadians } from '../defineSkill.ts';

/** A share of spell power, and how much more it is for each condition, as a share of that. */
export const VERDICT = { blast: 3.5, more: 0.25 };
export const VERDICT_THEME = { hot: 0xffffff, main: 0xffe27a, deep: 0x9a6a10 };

/** What goes off where someone is judged. Their buffs are its stacks, see `BuffDef.burstsInto`. */
export const verdict = defineMonsterSkill({
    theme: VERDICT_THEME,
    vfx: { explosion: 'burst' },

    lane: 'spell',
    scales: { blast: 'spell' },
    windup: 0,
    recovery: 0,
    cooldown: 0,
    moveFactor: 1,
    area: { range: 1, arc: toRadians(360) },
    values: { ...VERDICT, radius: 2.9 },
    outlivesUser: true,
    execute(ctx) {
        const { blast, more, radius } = ctx.values;
        const conditions = Object.keys(ctx.stacks).filter(ctx.isCondition).length;
        void ctx.explode(ctx.aim, radius, blast * (1 + more * conditions));
    },
});
