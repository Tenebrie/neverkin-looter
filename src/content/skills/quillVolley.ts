import { toRadians, defineMonsterSkill } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { toVector } from '../direction.ts';
import { getLostPower } from '../riftPower.ts';

/** Seconds that a spine flies to the end of its range, as `EFFECT_SECONDS.quills` draws it. */
const FLIGHT = 1.3;
/** Between two looks at what the spines touch. */
const STEP = 0.05;
/**
 * How much further than its width a spine asks whether it hit someone. Players answer for where they
 * are on their own screen, which can be a step ahead.
 */
const LENIENCE = 1;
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
        let flying = Array.from({ length: spines }, (_, index) => ({
            angle: facing + spread * (spines > 1 ? index / (spines - 1) - 0.5 : 0),
            state: 'free',
        }));
        for (let flown = BACK; flown <= range && flying.length > 0; flown += speed * STEP) {
            flying = flying.filter(({ state }) => state !== 'stopped');
            for (const spine of flying) {
                if (spine.state === 'asking') continue;
                const way = toVector(spine.angle, flown);
                const at = { x: start.x + way.x, y: start.y + way.y };
                if (ctx.opponents(at, width + LENIENCE).length === 0) continue;
                spine.state = 'asking';
                // It flies on until someone says that it hit them.
                void ctx.explode(at, width, damage * getLostPower(ctx)).then((hits) => {
                    spine.state = hits.some(({ landed }) => landed) ? 'stopped' : 'free';
                });
            }
            await ctx.wait(STEP);
        }
    },
});
