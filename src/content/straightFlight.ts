import type { Actor, SkillContext, Vec2 } from '../sim/api.ts';
import { toVector } from './direction.ts';

/** Between two looks at what it touches, in seconds. */
const STEP = 1 / 60;

/** How far something has flown a step later. The last step ends right at its range, so that it hits all the way. Past that, it is over. */
export const flyOn = (flown: number, step: number, range: number): number =>
    flown < range ? Math.min(flown + step, range) : Infinity;

/**
 * Something that flies straight ahead of its user until it meets someone, or a wall. Returns where it ended, and which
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
    for (let flown = width; flown <= ctx.range; flown = flyOn(flown, step, ctx.range)) {
        const way = toVector(facing, flown);
        const at = { x: start.x + way.x, y: start.y + way.y };
        const [target] = ctx.opponents(at, width, { from: from ?? at, hits });
        from = at;
        if (target || ctx.hasReachedAlly()) return { at, target };
        const end = ctx.getEnd(at);
        if (end !== at) return { at: end, target };
        await ctx.wait(STEP);
    }
    return { at: from ?? start, target: undefined };
}

/**
 * All of a skill's `shots` at once, each until it meets someone or a wall. Whoever is so close that several touch them
 * stops them all, and of those that touch them at once, the one that goes straightest at them comes first. `onMeet`
 * hears of each, and how far it had flown. With `asOne`, it hears of those that touch someone at the same moment
 * together, and an ally whom they are aimed at gets what all that go their way would deal.
 */
export async function flyFan(
    ctx: SkillContext,
    {
        damageAt,
        width,
        seconds,
        asOne = false,
        onMeet,
    }: {
        /** What one deals once it has flown this far. */
        damageAt: (flown: number) => number;
        width: number;
        seconds: number;
        asOne?: boolean;
        onMeet: (target: Actor, flown: number, shots: number) => void;
    },
): Promise<void> {
    const start = { ...ctx.user.position };
    const step = (ctx.range / seconds) * STEP;
    const placeOn = (heading: number, flown: number): Vec2 => {
        const way = toVector(heading, flown);
        return { x: start.x + way.x, y: start.y + way.y };
    };
    /** How far beside the way of one something is. */
    const getAside = (heading: number, { x, y }: Vec2) =>
        Math.abs((x - start.x) * Math.sin(heading) - (y - start.y) * Math.cos(heading));
    const countTowards = (at: Vec2) =>
        ctx.shots.filter((heading) => getAside(heading, at) < width + ctx.radiusOf(ctx.user))
            .length;
    let flying = [...ctx.shots];
    // Nowhere before at first, so that they meet nobody behind their user.
    for (
        let flown = width, before = width;
        flown <= ctx.range;
        before = flown, flown = flyOn(flown, step, ctx.range)
    ) {
        const damage = damageAt(flown);
        const hits = {
            by: 'projectile' as const,
            damage: asOne ? (at: Vec2) => damage * Math.max(1, countTowards(at)) : damage,
            pierces: false,
        };
        const touching = flying.flatMap((heading) => {
            const from = placeOn(heading, before);
            return ctx.opponents(placeOn(heading, flown), width, { from, hits }).map((target) => {
                return { heading, target, aside: getAside(heading, target.position) };
            });
        });
        const met = new Map<Actor, number>();
        for (const { heading, target } of touching.toSorted((a, b) => a.aside - b.aside)) {
            // Whoever has just died stops nothing more.
            if (!flying.includes(heading) || target.health <= 0) continue;
            flying = flying.filter((other) => other !== heading);
            if (asOne) met.set(target, (met.get(target) ?? 0) + 1);
            else onMeet(target, flown, 1);
        }
        for (const [target, shots] of met) onMeet(target, flown, shots);
        flying = flying.filter((heading) => {
            const at = placeOn(heading, flown);
            return ctx.getEnd(at) === at;
        });
        if (flying.length === 0 || ctx.hasReachedAlly()) return;
        await ctx.wait(STEP);
    }
}

/** The same, where only the first that hits someone deals its full damage to them. */
export function flyAsFan(
    ctx: SkillContext,
    {
        again,
        ...flight
    }: {
        damageAt: (flown: number) => number;
        /** The share of that which it deals to someone whom another one has hit, from 0 to 1. */
        again: number;
        width: number;
        seconds: number;
    },
): Promise<void> {
    const met = new Set<number>();
    return flyFan(ctx, {
        ...flight,
        onMeet(target, flown) {
            const share = met.has(target.id) ? again : 1;
            met.add(target.id);
            void ctx.damage(target, flight.damageAt(flown) * share, { direct: true });
        },
    });
}
