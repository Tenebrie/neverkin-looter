import { toRadians, defineBasicAttack } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { flySpine } from '../quillFlight.ts';

/** How far its spines fly, and the angle that they spread over, in radians. */
const values = { damage: 5, spines: 5, width: 0.2, range: 9, spread: toRadians(50) };

/**
 * Whips its back around and shakes its spines loose: a fan of them, with room to stand between from afar. Each stops in the first one it meets.
 */
export const quillVolley = defineBasicAttack({
    theme: BLOOM_THEME,
    vfx: { cast: 'quills', pose: 'bristle' },

    windup: 0.25,
    recovery: 0.6,
    cooldown: 2.6,
    moveFactor: 0,
    area: { range: values.range, arc: values.spread },
    aims: 'shot',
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
