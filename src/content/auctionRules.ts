import type { AuctionDef } from '../sim/api.ts';
import { getRiftDamage } from './riftPower.ts';

/**
 * The health of a typical player at level 1, see `docs/balance.md`. It counts as growing with all that a rift adds to
 * damage, or else monsters who hit harder on a higher difficulty would attack less often, and deal no more than before.
 */
export const TYPICAL_HEALTH = 100;

/** How enemies take turns to attack a player. An experiment. */
export const auction: AuctionDef = {
    getTypicalHealth: ({ buffs }) => TYPICAL_HEALTH * getRiftDamage((name) => buffs[name]?.stacks),
    perSecond: { few: 0.15, many: 0.3 },
    enemies: { few: 3, many: 15 },
    savedSeconds: 0.5,
    longestPause: 2.5,
    // So that they come as often as when they dealt half as much, see `docs/balance.md`.
    warnedCost: 0.5,
};
