import type { AuctionDef } from '../sim/api.ts';
import { getPowerFactor } from '../sim/api.ts';

/** The health of a typical player at level 1, see `docs/balance.md`. It grows along the power curve. */
export const TYPICAL_HEALTH = 100;

/** How enemies take turns to attack a player. An experiment. */
export const auction: AuctionDef = {
    getTypicalHealth: ({ buffs }) =>
        TYPICAL_HEALTH * getPowerFactor(1 + (buffs.riftborn?.stacks ?? 0)),
    perSecond: { few: 0.15, many: 0.25 },
    enemies: { few: 3, many: 15 },
    savedSeconds: 0.5,
    longestPause: 2.5,
};
