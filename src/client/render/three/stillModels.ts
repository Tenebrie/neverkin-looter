import type { StillModel } from '../renderer.ts';
import { bonfire, crate, lantern, log, stall, tent, torch } from './models/campModels.ts';
import { chest } from './models/chestModel.ts';
import { mushrooms, tree } from './models/natureModels.ts';
import type { BuildModel } from './modelParts.ts';
import { portal } from './models/portalModel.ts';
import { riftstone } from './models/riftstoneModel.ts';
import { crystal, pillar, rubble } from './models/ruinsModels.ts';
import { statue } from './models/statueModel.ts';

/** How to build everything that stands still. For actors, see `actorModels.ts`. */
export const stillModels: Record<StillModel['name'], BuildModel> = {
    riftstone,
    portal,
    statue,
    chest,
    bonfire,
    torch,
    log,
    tent,
    stall,
    crate,
    lantern,
    tree,
    mushrooms,
    pillar,
    crystal,
    rubble,
};
