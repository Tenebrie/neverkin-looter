import { join } from 'node:path';
import { getMainCheckout } from './mainCheckout.ts';

/**
 * Where a game is saved: in `saves` of the main checkout, whichever worktree it runs in, so that it
 * survives them. `play` and `dev` have one each.
 */
export const getSaveFile = (name: 'play' | 'dev', from = import.meta.dirname): string =>
    join(getMainCheckout(from), 'saves', `${name}.json`);
