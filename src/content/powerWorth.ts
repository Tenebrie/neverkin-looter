import type { Content } from '../sim/api.ts';

/**
 * Spell power comes in twice as many points as attack damage, so that small amounts of it on an item don't
 * look like nothing. So skills deal half as large a share of it.
 */
export const powerWorth = { spell: 0.5 } as const satisfies Content['powerWorth'];
