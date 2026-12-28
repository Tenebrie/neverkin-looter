import { BEAT, BEATS_IN_BAR } from '../../sim/api.ts';
import { getPart, PHRASE } from '../actors/fountainDiva/divaParts.ts';
import type { DivaMemory } from '../actors/fountainDiva/divaStage.ts';
import { EARSHOT, playFields } from '../actors/fountainDiva/divaStage.ts';
import { defineWarnedAttack } from '../defineSkill.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

const LIGHT = { hot: 0xffffff, main: 0xffe9c4, deep: 0x8a5a2c };
const GOWN = { hot: 0xfff0f7, main: 0xff4a9a, deep: 0x6a0f4a };

/**
 * The encore of the diva, who dances. A spotlight follows someone for two beats and stands still for two before the water
 * comes, then the fields once more, then another spotlight, and at the end her gown opens and she turns.
 */
export const lastDance = defineWarnedAttack({
    theme: GOWN,
    vfx: {
        pose: 'dance',
        explosion: 'geyser',
        variants: {
            spotlight: { theme: LIGHT },
            round: { theme: GOWN },
            star: { theme: GOWN },
            turn: { theme: GOWN, explosion: 'slam' },
        },
    },

    ...PHRASE,
    moveFactor: 1,
    area: { range: EARSHOT, arc: Math.PI * 2 },
    hitsAllAround: true,
    values: {
        damage: getWarnedDamage(1, { ofBoss: true, times: 3 }),
        soloDamage: getWarnedDamage(2, { ofBoss: true, times: 3 }),
        // Less than its warning allows, as the light may strike right before it.
        turnDamage: getWarnedDamage(1.6, { ofBoss: true }),
        solo: 2.5,
        turn: 6,
    },
    dealsInAll: ({ damage, soloDamage, turnDamage }) => damage + soloDamage * 2 + turnDamage,
    canUse: (self) => getPart(self) === 'encore',
    async execute(ctx) {
        const { damage, soloDamage, turnDamage, solo, turn } = ctx.values;
        const memory = ctx.user.memory as DivaMemory | undefined;
        const shine = async () => {
            const everyone = ctx.targets();
            const others = everyone.filter(({ id }) => id !== memory?.star);
            const choice = others.length > 0 ? others : everyone;
            const star = choice[Math.floor(ctx.random() * choice.length)];
            if (!star) return;
            if (memory) memory.star = star.id;
            const how = { variant: 'spotlight' };
            await ctx.telegraph(star, solo, BEAT * 2, how);
            const spot = { ...star.position };
            await ctx.telegraph(spot, solo, BEAT * 2, how);
            ctx.explode(spot, solo, soloDamage, how);
        };
        await ctx.waitForBeat(BEATS_IN_BAR);
        void shine();
        await ctx.waitForBeat(BEATS_IN_BAR);
        await ctx.wait(BEAT * 2);
        void playFields(ctx, ctx.random() < 0.5 ? 'round' : 'star', BEAT * 2, damage);
        await ctx.waitForBeat(BEATS_IN_BAR);
        void shine();
        await ctx.waitForBeat(BEATS_IN_BAR);
        await ctx.telegraph(ctx.user, turn, BEAT * BEATS_IN_BAR, { variant: 'turn' });
        ctx.explode(ctx.user, turn, turnDamage, { variant: 'turn' });
    },
});
