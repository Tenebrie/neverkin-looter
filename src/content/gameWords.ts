// What words in texts stand for, as numbers. The glossary explains them with these, and whatever says such a
// word goes by them.

import { MELEE_REACH } from '../sim/api.ts';

/** Below this share of its maximum health, someone is on low health. */
export const LOW_HEALTH = 0.5;
/** How long someone has to stand still to be stationary, in seconds. */
export const STATIONARY = 1;
/** How far away someone in another's presence may be, in world units. */
export const PRESENCE = 8;
/** How long ago recently may be, in seconds. */
export const RECENTLY = 4;
/** How close a monster has to be for its hit to count as melee. */
export const MELEE = MELEE_REACH;
