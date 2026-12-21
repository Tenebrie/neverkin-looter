import type { EntityDef } from '../sim/api.ts';
import { exitPortal } from './entities/exitPortal.ts';
import { fancyChest } from './entities/fancyChest.ts';
import { hugStatue } from './entities/hugStatue.ts';
import { portal } from './entities/portal.ts';
import { riftstone } from './entities/riftstone.ts';

/** Every entity that isn't an actor. Those are in `allActors.ts`. */
export const entities = {
    riftstone,
    portal,
    exitPortal,
    hugStatue,
    fancyChest,
} satisfies Record<string, EntityDef>;
