import type { Handling } from '../../src/sim/world.ts';

/** For tests that count on where someone stands: nobody steps into their attacks, see `strikeSteps.ts`. */
export const NO_STEPS: Handling = { step: { light: 0, heavy: 0 } };
