import type { Actor, SkillContext, Vec2 } from '../sim/api.ts';
import { toVector } from './direction.ts';

/** Between two looks at what it touches, in seconds. */
const STEP = 1 / 60;

/**
 * Something that flies straight ahead of its user until it meets someone. Returns where it ended, and which
 * opponent it met there, if any. Aimed at an ally, it ends at them. `seconds` is how long it would take to the end of the skill's range.
 */
export async function flyToFirst(
    ctx: SkillContext,
    { damage, width, seconds }: { damage: number; width: number; seconds: number },
): Promise<{ at: Vec2; target: Actor | undefined }> {
    const { facing } = ctx.user;
    const start = { ...ctx.user.position };
    const step = (ctx.range / seconds) * STEP;
    const hits = { by: 'projectile', damage, pierces: false } as const;
    /** Where it last looked. Nowhere at first, so that it meets nobody behind its user. */
    let from: Vec2 | undefined;
    for (let flown = width; flown <= ctx.range; flown += step) {
        const way = toVector(facing, flown);
        const at = { x: start.x + way.x, y: start.y + way.y };
        const [target] = ctx.opponents(at, width, { from: from ?? at, hits });
        from = at;
        if (target || ctx.hasReachedAlly()) return { at, target };
        await ctx.wait(STEP);
    }
    return { at: from ?? start, target: undefined };
}
