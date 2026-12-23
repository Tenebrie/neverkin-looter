import type { ClassDef } from '../sim/api.ts';
import { briar } from './classes/briar.ts';
import { hexdealer } from './classes/hexdealer.ts';
import { moire } from './classes/moire.ts';

/** In the order in which players choose from them. */
export const classes = { hexdealer, briar, moire } satisfies Record<string, ClassDef>;
