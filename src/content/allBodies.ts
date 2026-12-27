import type { ClassBodyDef } from '../sim/api.ts';
import { cervitaurBody } from './bodies/cervitaurBody.ts';
import { humanBody } from './bodies/humanBody.ts';

/** In the order in which players choose from them, whichever is the usual one of their class. */
export const bodies = {
    human: humanBody,
    cervitaur: cervitaurBody,
} satisfies Record<string, ClassBodyDef>;
