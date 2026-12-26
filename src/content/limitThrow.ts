import type { SkillContext } from '../sim/api.ts';

/** The spot aimed at, or the last one on the way there that can be reached: not too far, and before any wall. */
export function limitThrow(
    { user, aim, getEnd }: Pick<SkillContext, 'user' | 'aim' | 'getEnd'>,
    distance: number,
) {
    const { position } = user;
    const [x, y] = [aim.x - position.x, aim.y - position.y];
    const part = Math.min(1, distance / Math.max(0.001, Math.hypot(x, y)));
    return getEnd({ x: position.x + x * part, y: position.y + y * part });
}
