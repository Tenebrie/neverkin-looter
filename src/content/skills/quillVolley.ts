import { toRadians, defineMonsterSkill } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { toVector } from '../direction.ts';
import { getLostPower } from '../riftPower.ts';

/** Seconds that a spine flies to the end of its range, as `EFFECT_SECONDS.quills` draws it. */
const FLIGHT = 1.3;
/** Between two looks at what the spines touch. */
const STEP = 0.05;
/** Where the spines leave its back, from its middle. */
const BACK = 0.3;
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
        const { damage, spines, width, range, spread } = ctx.values;
        const { facing } = ctx.user;
        const start = { ...ctx.user.position };
        const speed = range / FLIGHT;
        let flying = Array.from(
            { length: spines },
            (_, index) => facing + spread * (spines > 1 ? index / (spines - 1) - 0.5 : 0),
        );
        for (let flown = BACK; flown <= range && flying.length > 0; flown += speed * STEP) {
            flying = flying.filter((angle) => {
                const way = toVector(angle, flown);
                const at = { x: start.x + way.x, y: start.y + way.y };
                if (ctx.opponents(at, width).length === 0) return true;
                ctx.explode(at, width, damage * getLostPower(ctx));
                return false;
            });
            await ctx.wait(STEP);
        }
    },
});
