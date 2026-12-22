import type { FileModel } from '../../renderer.ts';
import type { BuildModel, BuiltModel } from '../modelParts.ts';
import { createFlames } from './flames.ts';
import { createLightColumn } from './lightColumnModel.ts';
import { createPortalSheet } from './portalModel.ts';
import { createSteam } from './steam.ts';

/** How big a fire's flames are where a file marks one, against those of `createFlames`. */
const FLAME_SIZE = 0.4;

/**
 * A model from a file, which marks where its light shines from, and where flames burn, steam or a
 * column of light rises or a portal stands, if any.
 */
export const file: BuildModel<FileModel> = ({ file: name, color }, _random, { files }) => {
    const found = files.get(name);
    if (!found) throw new Error(`The model file ${name} wasn't loaded`);
    const built: BuiltModel = { parts: [{ shape: found.shape, color, painted: true }] };
    const light = found.marks.get('light');
    if (light) built.lightAt = light;
    const flame = found.marks.get('flame');
    if (flame) {
        built.moving = createFlames(color, FLAME_SIZE);
        built.moving.object.position.copy(flame);
    }
    const column = found.marks.get('column');
    if (column) {
        built.moving = createLightColumn(color);
        built.moving.object.position.copy(column);
    }
    const steam = found.marks.get('steam');
    if (steam) {
        built.moving = createSteam();
        built.moving.object.position.copy(steam);
    }
    const sheet = found.marks.get('portal');
    if (sheet) {
        built.moving = createPortalSheet(color);
        built.moving.object.position.copy(sheet);
    }
    return built;
};
