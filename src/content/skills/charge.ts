import { defineMonsterSkill, toRadians, toTracking } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';

const SPEED = 13;
/** Between two looks at who is in the way, in seconds. */
const STEP = 0.03;
/** Squarely enough into a wall to stop there, see `getImpact`. */
const CRASH = 0.5;

/**
 * Up on its hind legs, and then all the way to whoever is too far to bite. It does nothing by itself: a rat stops
 * where it can bite, which is what it does next. Who steps aside in time is run past.
 */
export const charge = defineMonsterSkill({
    theme: BLOOM_THEME,
    vfx: { pose: 'rear' },

    windup: 0.3,
    recovery: 0.6,
    cooldown: 4,
    moveFactor: 0.2,
    // How far away it starts from.
    area: { range: 8, arc: toRadians(20) },
    tracks: toTracking('shot'),
    leastDistance: 3,
    values: { touch: 0.9 },
    carries: { by: 'dash', speed: () => SPEED, steering: { by: 'aim', speed: 1.2 } },
    async execute(ctx) {
        let from = { ...ctx.user.position };
        while (ctx.isInUse()) {
            const { position } = ctx.user;
            const isThere = ctx.opponents(position, ctx.values.touch, { from }).length > 0;
            if (isThere || ctx.getImpact() >= CRASH) {
                ctx.endUse();
                return;
            }
            from = { ...position };
            await ctx.wait(STEP);
        }
    },
});
