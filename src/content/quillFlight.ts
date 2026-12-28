import { flyOn } from './straightFlight.ts';
import type { SkillContext, Vec2 } from '../sim/api.ts';
import { toVector } from './direction.ts';
import { getLostPower } from './riftPower.ts';

/** Seconds that a spine flies to the end of its range, as `EFFECT_SECONDS.quills` draws it. */
export const FLIGHT = 0.8;
/** Between two looks at what a spine touches. */
const STEP = 0.05;
/**
 * How much further than its width a spine asks whether it hit someone. Players answer for where they
 * are on their own screen, which can be a step ahead.
 */
const LENIENCE = 1;
/** Where the spines leave its back, from its middle. */
const BACK = 0.3;

/** A spine that a rat shook loose. It stops in the first it meets, or at a wall. */
export async function flySpine(
    ctx: SkillContext<{ damage: number; width: number; range: number }>,
    start: Vec2,
    angle: number,
): Promise<void> {
    const { damage, width, range } = ctx.values;
    const speed = range / FLIGHT;
    let state: 'free' | 'asking' | 'stopped' = 'free';
    const isStopped = () => state === 'stopped';
    for (
        let flown = BACK;
        flown <= range && !isStopped();
        flown = flyOn(flown, speed * STEP, range)
    ) {
        const way = toVector(angle, flown);
        const at = { x: start.x + way.x, y: start.y + way.y };
        if (ctx.getEnd(at) !== at) return;
        if (state === 'free' && ctx.opponents(at, width + LENIENCE).length > 0) {
            state = 'asking';
            // It flies on until someone says that it hit them.
            void ctx.explode(at, width, damage * getLostPower(ctx)).then((hits) => {
                state = hits.some((hit) => hit.landed || hit.evaded) ? 'stopped' : 'free';
            });
        }
        await ctx.wait(STEP);
    }
}
