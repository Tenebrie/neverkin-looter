import type { Actor, SkillContext } from '../sim/api.ts';

/** Whom front hooves reach: the closest one ahead of their owner, and nobody behind them. */
export function findBoxed(ctx: SkillContext, damage: number): Actor | undefined {
    const { x, y } = ctx.user.position;
    const distanceTo = ({ position }: Actor) => Math.hypot(position.x - x, position.y - y);
    const [closest] = ctx
        .targets({ by: 'projectile', damage, pierces: false })
        .toSorted((a, b) => distanceTo(a) - distanceTo(b));
    return closest;
}
