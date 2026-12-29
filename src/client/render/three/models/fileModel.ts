import * as THREE from 'three/webgpu';
import type { FileModel } from '../../renderer.ts';
import type { BuildModel, BuiltModel } from '../modelParts.ts';
import { createFlames } from './flames.ts';
import { createLightColumn } from './lightColumnModel.ts';
import { createMoonshaft } from './moonshaft.ts';
import { createPortalSheet } from './portalModel.ts';
import { createSteam } from './steam.ts';

/** How big a fire's flames are where a file marks one, against those of `createFlames`. */
const FLAME_SIZE = 0.4;

/**
 * A model from a file, which marks where its light shines from, and where flames burn, steam or a
 * column of light rises, the moon shines in or a portal stands, if any.
 */
export const file: BuildModel<FileModel> = (
    { file: name, color, tintsGlow = false },
    _random,
    { files },
) => {
    const found = files.get(name);
    if (!found) return standIn(color);
    const shape = tintsGlow ? tintGlow(found.shape, color) : found.shape;
    const built: BuiltModel = { parts: [{ shape, color, painted: true }] };
    if (found.glass) built.glass = [{ shape: found.glass, color, painted: true }];
    if (found.covered)
        built.covered = [{ shape: found.covered, color, painted: true, covered: true }];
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
    const moon = found.marks.get('moon');
    if (moon) {
        built.moving = createMoonshaft(color);
        built.moving.object.position.copy(moon);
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

/** For a file that couldn't be loaded, so that one sees where it belongs. */
const standIn = (color: number): BuiltModel => ({
    parts: [
        { shape: new THREE.BoxGeometry(0.6, 1, 0.6), color: 0x6c7680, at: [0, 0.5, 0] },
        { shape: new THREE.BoxGeometry(0.3, 0.3, 0.3), color, glow: 0.6, at: [0, 1.2, 0] },
    ],
});

/** How bright what shines in a colour of its own is. Any brighter, and lamps turn white. */
const TINTED = 0.6;

/** The same shape, with everything that shines in this colour. */
function tintGlow(shape: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
    const tinted = shape.clone();
    const { r, g, b } = new THREE.Color(color).multiplyScalar(TINTED);
    const colors = tinted.getAttribute('color');
    const glows = tinted.getAttribute('glow');
    for (let i = 0; i < glows.count; i++) {
        if (glows.getX(i) === 0) continue;
        colors.setXYZ(i, colors.getX(i) * r, colors.getY(i) * g, colors.getZ(i) * b);
    }
    return tinted;
}
