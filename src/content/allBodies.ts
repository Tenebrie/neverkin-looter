import type { ClassBodyDef } from '../sim/api.ts';
import { cervitaurBody } from './bodies/cervitaurBody.ts';
import { humanBody } from './bodies/humanBody.ts';

export const bodies = {
    human: humanBody,
    cervitaur: cervitaurBody,
} satisfies Record<string, ClassBodyDef>;
