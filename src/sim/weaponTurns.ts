import type { Action } from './skills.ts';
import type { Actor } from './world.ts';

/**
 * Which of two weapons something is done with: every even number is the main hand's, and every odd one the
 * other's. `both` is one attack with the two of them.
 */
export type WeaponTurn = number | 'both';

/**
 * Whose turn it is of two weapons that a skill uses: that of the skill in use, or else of the next one.
 * Told of a use, it is the turn of that one. A skill that uses both at once has no turn, so nothing about it goes by
 * this, see `SkillDef.twoWeapons`.
 */
export const getTurn = (
    { swings = 0, action: current }: Pick<Actor, 'swings' | 'action'>,
    action: Pick<Action, 'executed'> | null = current,
): number => Math.max(0, swings - (action?.executed ? 1 : 0));
