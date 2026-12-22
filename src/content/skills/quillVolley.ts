import { toRadians, defineMonsterSkill } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { flySpine } from '../quillFlight.ts';

/** How far its spines fly, and the angle that they spread over, in radians. */
const values = { damage: 6, spines: 5, width: 0.2, range: 9, spread: toRadians(50) };

/**
 * Turns its back, raises its spines and shakes them loose: a fan of them, slow enough to step
 * between from afar, or to dodge. Each stops in the first one it meets.
 */
export const quillVolley = defineMonsterSkill({
    theme: BLOOM_THEME,
    vfx: { cast: 'quills', pose: 'bristle' },

    windup: 0.8,
    recovery: 0.6,
    cooldown: 2.6,
    moveFactor: 0,
    area: { range: values.range, arc: values.spread },
    values,
    outlivesUser: true,
    async execute(ctx) {
        const { spines, spread } = ctx.values;
        const { facing } = ctx.user;
        const start = { ...ctx.user.position };
        await Promise.all(
            Array.from({ length: spines }, (_, index) =>
                flySpine(
                    ctx,
                    start,
                    facing + spread * (spines > 1 ? index / (spines - 1) - 0.5 : 0),
                ),
            ),
        );
    },
});
