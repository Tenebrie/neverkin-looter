import type { SkillContext } from '../sim/api.ts';

/** The spot aimed at, or the closest one to it that can be reached. */
export function limitThrow({ user, aim }: Pick<SkillContext, 'user' | 'aim'>, distance: number) {
    const { position } = user;
    const [x, y] = [aim.x - position.x, aim.y - position.y];
    const part = Math.min(1, distance / Math.max(0.001, Math.hypot(x, y)));
    return { x: position.x + x * part, y: position.y + y * part };
}
