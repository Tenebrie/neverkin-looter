import { BEAT, BEATS_IN_BAR } from '../../sim/api.ts';
import { PHRASE, playsFountain } from '../actors/fountainDiva/divaParts.ts';
import type { FieldKind } from '../actors/fountainDiva/divaStage.ts';
import { EARSHOT, playFields } from '../actors/fountainDiva/divaStage.ts';
import { defineWarnedAttack } from '../defineSkill.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

const MINT = { hot: 0xf2fffa, main: 0x7dffd8, deep: 0x14706a };
const PINK = { hot: 0xfff0f7, main: 0xff7dbb, deep: 0x8a1c58 };

/**
 * The first verse of the diva, and her chorus once all her loudspeakers are broken. Water shoots out of the round fields on the first beat of a bar, and out of the stars on
 * that of the next. In the last bar, the hem of her gown comes down on whoever is close to her.
 */
export const fountainShow = defineWarnedAttack({
    theme: MINT,
    vfx: {
        pose: 'conduct',
        explosion: 'geyser',
        variants: {
            round: { theme: MINT },
            star: { theme: PINK },
            hem: { theme: PINK, explosion: 'slam' },
        },
    },

    ...PHRASE,
    moveFactor: 0,
    area: { range: EARSHOT, arc: Math.PI * 2 },
    hitsAllAround: true,
    values: {
        damage: getWarnedDamage(1, { ofBoss: true, times: 3 }),
        hemDamage: getWarnedDamage(1.5, { ofBoss: true }),
        hem: 5.5,
    },
    dealsInAll: ({ damage, hemDamage }) => damage * 3 + hemDamage,
    canUse: playsFountain,
    async execute(ctx) {
        const { damage, hemDamage, hem } = ctx.values;
        const kinds: readonly FieldKind[] = ['round', 'star', 'round'];
        for (const kind of kinds) {
            await ctx.waitForBeat(BEATS_IN_BAR);
            await ctx.wait(BEAT * 2);
            // It lands on the first beat of the next bar.
            void playFields(ctx, kind, BEAT * 2, damage);
        }
        await ctx.waitForBeat(BEATS_IN_BAR);
        await ctx.telegraph(ctx.user, hem, BEAT * 3, { variant: 'hem' });
        ctx.explode(ctx.user, hem, hemDamage, { variant: 'hem' });
    },
});
