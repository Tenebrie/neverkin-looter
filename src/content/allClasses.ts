import type { ClassDef } from '../sim/api.ts';
import { dancer } from './classes/dancer.ts';
import { hexdealer } from './classes/hexdealer.ts';
import { sentinel } from './classes/sentinel.ts';

/** In the order in which players choose from them. */
export const classes = { hexdealer, sentinel, dancer } satisfies Record<string, ClassDef>;
