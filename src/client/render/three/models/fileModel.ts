import type { FileModel } from '../../renderer.ts';
import type { BuildModel, BuiltModel } from '../modelParts.ts';
import { createFlames } from './campModels.ts';

/** How big a fire's flames are where a file marks one, against a bonfire's. */
const FLAME_SIZE = 0.4;

/** A model from a file, which marks where its light shines from and where flames burn, if any. */
export const file: BuildModel<FileModel> = ({ file: name, color }, _random, { files }) => {
    const found = files.get(name);
    if (!found) throw new Error(`The model file ${name} wasn't loaded`);
    const built: BuiltModel = { parts: [{ shape: found.shape, color, painted: true }] };
    const light = found.marks.get('light');
    if (light) built.lightHeight = light.y;
    const flame = found.marks.get('flame');
    if (flame) {
        built.moving = createFlames(color, FLAME_SIZE);
        built.moving.object.position.copy(flame);
    }
    return built;
};
