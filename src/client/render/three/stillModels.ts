import type { StillModel } from '../renderer.ts';
import { chest } from './models/chestModel.ts';
import { file } from './models/fileModel.ts';
import type { BuildContext, BuildModel, BuiltModel } from './modelParts.ts';
import { portal } from './models/portalModel.ts';
import { riftstone } from './models/riftstoneModel.ts';
import { crystal, pillar, rubble } from './models/ruinsModels.ts';
import { statue } from './models/statueModel.ts';
import { torch } from './models/torchModel.ts';

type Builders = {
    [Name in StillModel['name']]: BuildModel<Extract<StillModel, { name: Name }>>;
};

/** How to build everything that stands still. For actors, see `actorModels.ts`. */
const stillModels: Builders = {
    riftstone,
    portal,
    statue,
    chest,
    torch,
    pillar,
    crystal,
    rubble,
    file,
};

export function buildStillModel(
    model: StillModel,
    random: () => number,
    context: BuildContext,
): BuiltModel {
    // Each builder takes the model of its own name, which TypeScript can't follow through the lookup.
    const build = stillModels[model.name] as BuildModel;
    return build(model, random, context);
}
