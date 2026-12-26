import type { EntityDef } from '../sim/api.ts';
import { exitPortal } from './entities/exitPortal.ts';
import { frogChoir } from './entities/frogChoir.ts';
import { hugStatue } from './entities/hugStatue.ts';
import { portal } from './entities/portal.ts';
import { riftstone } from './entities/riftstone.ts';
import { openedSideChest, sideChest } from './entities/sideChest.ts';
import { tin } from './entities/tin.ts';
import { townspeople } from './entities/townspeople.ts';

/** Every entity that isn't an actor. Those are in `allActors.ts`. */
export const entities = {
    riftstone,
    portal,
    exitPortal,
    hugStatue,
    sideChest,
    openedSideChest,
    tin,
    ...townspeople,
    ...frogChoir,
} satisfies Record<string, EntityDef>;
