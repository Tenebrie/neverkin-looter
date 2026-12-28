import type { Handling } from '../../src/sim/world.ts';

/** For tests that count on where someone stands: nobody steps into their attacks or back from them, see `strikeSteps.ts`. */
export const NO_STEPS: Handling = { step: { light: 0, heavy: 0, lightBack: 0, heavyBack: 0 } };
