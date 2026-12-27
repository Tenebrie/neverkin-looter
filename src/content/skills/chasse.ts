import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { isTied, ROSE_THEME } from '../ribbons.ts';

const SECONDS = 0.4;

/** Dances wherever she is going, and cuts whoever is in the way. */
export const chasse = definePlayerSkill({
    name: 'Chassé',
    description: ({ damage }) =>
        `Hold to dance where you are moving, or towards the cursor when standing still. Each step deals ${damage} damage to enemies around you.\nEvery other step ties a ribbon to one of them.`,
    // Two shoes, one chasing the other.
    icon: 'M2 14 C5 12 7.6 12.4 9.4 9 L12 10.4 C11.4 14 9 17 3.4 17 C1.6 17 1 15 2 14 Z M12.4 9.4 C15.4 7.4 18 7.8 19.8 4.4 L22.4 5.8 C21.8 9.4 19.4 12.4 13.8 12.4 C12 12.4 11.4 10.4 12.4 9.4 Z M4 20 C9 18.4 13 22 20 17 L21 18.6 C14 24 9 20.4 4.6 21.8 Z',
    theme: ROSE_THEME,
    vfx: {
        isCloth: true,
        cast: 'chasse',
        castFollows: true,
        pose: { melee: 'backslash', ranged: 'turningShot', otherwise: 'lashBack' },
        explosion: 'snip',
    },
    category: 'basic',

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
