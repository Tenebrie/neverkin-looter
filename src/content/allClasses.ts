import type { ClassDef } from '../sim/api.ts';
import { dancer } from './classes/dancer.ts';
import { hexdealer } from './classes/hexdealer.ts';
import { warden } from './classes/warden.ts';

/** In the order in which players choose from them: strength, agility and intellect. */
export const classes = { warden, dancer, hexdealer } satisfies Record<string, ClassDef>;
