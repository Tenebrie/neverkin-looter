// What words in texts stand for, as numbers. The glossary explains them with these, and whatever says such a
// word goes by them.

import type { WordLimits } from '../sim/api.ts';
import { MELEE_REACH } from '../sim/api.ts';

/** What the simulation decides itself, as stats of whoever it is about may stretch these. */
export const words: WordLimits = { lowHealth: 0.35, stationary: 1, recently: 4 };
/** How far away someone in another's presence may be, in world units. */
export const PRESENCE = 8;
/** How close a monster has to be for its hit to count as melee. */
export const MELEE = MELEE_REACH;
