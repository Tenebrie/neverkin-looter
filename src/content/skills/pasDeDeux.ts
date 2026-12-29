import { shadeTheme } from '../shadeTheme.ts';
import type { SkillContext } from '../../sim/api.ts';
import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { limitThrow } from '../limitThrow.ts';
import { ROSE_THEME, WALTZ } from '../ribbons.ts';

/** How close to an ally one has to aim. */
const ASKED_WITHIN = 2;
/** What each cut does, see `waltzCut`. */
export const WALTZ_CUT = { damage: 0.12, healing: 0.01 };

const endWaltz = (ctx: SkillContext) => {
    for (const tie of ctx.ties()) if (tie.kind === 'waltz') ctx.untie(tie);
};

/** The partner that everyone forgot, or a better one. */
export const pasDeDeux = definePlayerSkill({
    name: 'Pas de Deux',
    description: ({ damage, seconds, healing }) =>
        `Dance with an ally, or with an empty suit where you aim. For ${seconds} s, a ribbon between you deals ${damage} damage a second to everyone it touches. While it touches anyone, it also restores ${Number((healing * 100).toFixed(1))}% of maximum health a second to you and your partner.\nPartners who stay close are In Step.`,
    icon: 'M7 1.5 A2.4 2.4 0 1 0 7.01 1.5 Z M17 1.5 A2.4 2.4 0 1 0 17.01 1.5 Z M4.5 7.5 L9.5 7.5 L12 9.5 L14.5 7.5 L19.5 7.5 L20 14 L18.5 14 L18.5 22.5 L15.5 22.5 L15.5 12.5 L12 12 L10 11 L12.5 22.5 L1.5 22.5 Z',
    theme: shadeTheme(ROSE_THEME, { hue: 10 }),
    vfx: { isCloth: true, pose: 'invite', explosion: 'moonburst' },
    category: 'support',

    scales: { damage: 'attack' },
    windup: 0.12,
    recovery: 0.25,
    cooldown: 9,
    moveFactor: CAST_PACE,
    area: { range: 1, arc: toRadians(90) },
    values: {
        // In a second, as nobody can count the cuts.
        damage: WALTZ_CUT.damage / WALTZ.every,
        healing: WALTZ_CUT.healing / WALTZ.every,
        ...{ seconds: WALTZ.seconds, maxThrow: 9 },
    },
    execute(ctx) {
        const { user } = ctx;
        endWaltz(ctx);
        const spot = limitThrow(ctx, ctx.values.maxThrow);
        const ally = ctx.friends(spot, ASKED_WITHIN).find(({ id }) => id !== user.id);
        ctx.tie('waltz', user, ally ?? spot);
        ctx.show(ally?.position ?? spot, 1.4);
    },
});
