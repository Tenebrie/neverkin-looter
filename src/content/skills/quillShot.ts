import { toRadians, defineBasicAttack } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { flySpine } from '../quillFlight.ts';

/** `apart` is between two spines, in seconds, as `EFFECT_FLIGHTS.quillShot` draws them. */
const values = { damage: 2, spines: 5, apart: 0.2, width: 0.2, range: 9 };

/**
 * Whips its back around and shakes its spines loose one after another, turning after its target all the while. Whoever runs on
 * gets away from most. Whoever takes a step and stops is caught by the last.
 */
export const quillShot = defineBasicAttack({
    theme: BLOOM_THEME,
    vfx: { cast: 'quillShot', pose: 'bristleOn' },

    windup: 0.2,
    // Until the last one has left, and a moment more.
    recovery: 1,
    cooldown: 2,
    moveFactor: 0,
    area: { range: values.range, arc: toRadians(6) },
    aims: {
        by: { degrees: 45 },
        again: Array.from({ length: values.spines - 1 }, (_, index) => (index + 1) * values.apart),
    },
    values,
    dealsInAll: ({ damage, spines }) => damage * spines,
    outlivesUser: true,
    async execute(ctx) {
        const { spines, apart } = ctx.values;
        const start = { ...ctx.user.position };
        await Promise.all(
            Array.from({ length: spines }, async (_, index) => {
                if (index > 0) {
                    await ctx.wait(index * apart);
                    // Dead or knocked down, it shakes no more of them loose. Those that fly go on.
                    if (!ctx.isInUse()) return;
                }
                // It goes on turning in between.
                await flySpine(ctx, start, ctx.user.facing);
            }),
        );
    },
});
