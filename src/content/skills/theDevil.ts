import { shadeTheme } from '../shadeTheme.ts';
import type { Actor, SkillContext } from '../../sim/api.ts';
import { getHarmLeft } from '../../sim/api.ts';
import { toRadians, definePlayerSkill, CAST_PACE } from '../defineSkill.ts';
import { limitThrow } from '../limitThrow.ts';
import { ARCANA_THEME } from '../tarotCards.ts';

/**
 * Gives everyone each condition that one of them has, as strong as on whoever has it worst. Not what
 * stops someone altogether, or one frozen enemy would stop a whole room.
 */
function shareConditions(
    ctx: Pick<SkillContext, 'copyBuff' | 'isCondition' | 'isFromTie' | 'isStun'>,
    all: Actor[],
) {
    const isShared = (name: string) =>
        ctx.isCondition(name) && !ctx.isStun(name) && !ctx.isFromTie(name);
    for (const name of new Set(all.flatMap(({ buffs }) => Object.keys(buffs)).filter(isShared))) {
        const [worst] = all.toSorted(
            ({ buffs: { [name]: a } }, { buffs: { [name]: b } }) =>
                getHarmLeft(b) - getHarmLeft(a) || (b?.stacks ?? 0) - (a?.stacks ?? 0),
        );
        for (const target of all) if (worst && target !== worst) ctx.copyBuff(worst, target, name);
    }
}

/** Drags enemies together, ready for something else to land on them, and binds them to each other. */
export const theDevil = definePlayerSkill({
    name: 'The Devil',
    description: ({ damage, delay }) =>
        `Throw a trap that springs after ${delay} s. It deals ${damage} damage, and enemies hit are Pulled to its middle.\nThey then share every [[Condition]] that any of them has, except those that stun.`,
    icon: 'M4 2 C4 7 6 9 8 9.5 A6 6 0 0 1 16 9.5 C18 9 20 7 20 2 C23 8 21 12 18 13 A6.2 6.2 0 0 1 6 13 C3 12 1 8 4 2 Z M11 19 L13 19 L13 23 L11 23 Z',
    theme: shadeTheme(ARCANA_THEME, { hue: -18, light: -0.06 }),
    vfx: { cast: 'throw', pose: 'deal', flight: 'card', explosion: 'moonburst' },
    category: 'offense',

    scales: { damage: 'spell' },
    windup: 0.12,
    recovery: 0.3,
    cooldown: 9,
    moveFactor: CAST_PACE,
    area: { range: 1, arc: toRadians(60) },
    values: { damage: 0.425, radius: 4.2, maxThrow: 11, delay: 0.6, pull: 0.25 },
    outlivesUser: true,
    async execute(ctx) {
        const { damage, radius, maxThrow, delay, pull } = ctx.values;
        const spot = limitThrow(ctx, maxThrow);
        await ctx.telegraph(spot, radius, delay, { from: { ...ctx.user.position } });
        const hits = await ctx.explode(spot, radius, damage);
        const caught = hits.flatMap(({ landed, target }) =>
            landed && target.health > 0 ? [target] : [],
        );
        shareConditions(ctx, caught);
        for (const target of caught) ctx.drag(target, spot, pull);
    },
});
