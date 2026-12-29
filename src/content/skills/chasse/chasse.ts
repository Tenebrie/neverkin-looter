import { shadeTheme } from '../../shadeTheme.ts';
import { definePlayerSkill, toRadians } from '../../defineSkill.ts';
import { isTied, ROSE_THEME } from '../../ribbons.ts';

const SECONDS = 0.4;

/** Dances wherever she is going, and cuts whoever is in the way. */
export const chasse = definePlayerSkill({
    name: 'Chassé',
    description: ({ damage }) =>
        `Hold to dance where you are moving, or towards the cursor when standing still. Each step deals ${damage} damage to enemies around you.\nEvery other step ties a ribbon to one of them.`,
    // Two shoes, one chasing the other.
    icon: 'M2 5 L5 4.4 C6 7.4 8.4 9.6 12.4 10.4 C14 10.8 14.4 12.4 13 12.8 C9.4 13.4 6 12.4 4.4 10 L4.4 13 L2.8 13 Z M9.6 13.6 L12.6 13 C13.6 16 16 18.2 20 19 C21.6 19.4 22 21 20.6 21.4 C17 22 13.6 21 12 18.6 L12 21.6 L10.4 21.6 Z M2 17 L7.6 17 L7.6 18.4 L2 18.4 Z M4 20.2 L8.4 20.2 L8.4 21.6 L4 21.6 Z',
    theme: shadeTheme(ROSE_THEME, { hue: -14, light: 0.02 }),
    vfx: {
        isCloth: true,
        cast: 'custom',
        castFollows: true,
        pose: { melee: 'backslash', otherwise: 'lashBack' },
        explosion: 'snip',
    },
    category: 'basic',
    isUnfinished: true,

    scales: { damage: 'spell' },
    adds: { damage: { attack: 0.3 } },
    windup: 0.12,
    recovery: SECONDS,
    moveFactor: 1,
    area: { range: 3, arc: toRadians(360) },
    hitsAllAround: true,
    aimBy: 'movement',
    values: { damage: 0.25, distance: 2.4 },
    carries: {
        by: 'dash',
        // Off quickly, and nearly still by the next one.
        speed: (seconds, { distance }) => (distance / SECONDS) * (1.7 - (1.4 * seconds) / SECONDS),
        steering: { by: 'moving', speed: 5 },
    },
    changeSelf: (self) =>
        self.stacksOf('offbeat') > 0 ? self.take('offbeat') : self.give('offbeat'),
    async execute(ctx) {
        const { damage } = ctx.values;
        const leaves = (ctx.stacks['offbeat'] ?? 0) > 0;
        const hits = await Promise.all(
            ctx.targets({ by: 'body', damage }).map(async (target) => {
                const { landed } = await ctx.damage(target, damage);
                return landed && target.health > 0 ? [target] : [];
            }),
        );
        if (!leaves) return;
        const struck = hits.flat();
        // Rather someone new than another one on the same.
        const target = struck.find((one) => !isTied(ctx, one)) ?? struck[0];
        if (target) ctx.tie('held', ctx.user, target);
    },
});
