import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createLightMap, createLitArea } from './lightMap.ts';
import { createMirrored, createWaterBuilder, findShores, WATER_LEVEL } from './stillWater.ts';

const pond = { rows: ['########', '#......#', '#..~~..#', '#......#', '########'], cell: 2 };

describe('still water', () => {
    it('mirrors what is beside it, and nothing further away', () => {
        const long = { ...pond, rows: pond.rows.map((line) => line + line.slice(-1).repeat(12)) };
        const isNear = findShores(long);
        expect(isNear?.(7, 5)).toBe(true);
        expect(isNear?.(3, 3)).toBe(true);
        expect(isNear?.(30, 5)).toBe(false);
    });

    it('is nowhere in a dungeon that has none', () => {
        expect(findShores({ ...pond, rows: ['####', '#..#', '####'] })).toBeUndefined();
    });

    it('shows nothing above itself of what it mirrors', () => {
        const box = new THREE.BoxGeometry(1, 6, 1);
        const mirrored = createMirrored(box, new THREE.MeshBasicNodeMaterial());
        const { min, max } = new THREE.Box3().setFromObject(mirrored);
        expect(max.y).toBeLessThanOrEqual(WATER_LEVEL + 1e-4);
        expect(min.y).toBeLessThan(WATER_LEVEL - 1);
    });

    it('shows what it mirrors nowhere but in the water', () => {
        const light = createLightMap(createLitArea({ x: 0, z: 0, width: 4, depth: 4 }));
        const build = createWaterBuilder(light, {
            color: 0,
            scum: { color: 0, share: 0 },
            edge: { pieces: [] },
            glass: { color: 0, bottom: 0, top: 1, behind: 0 },
        });
        const meshes = build(pond, []);
        for (const mesh of meshes) mesh.updateMatrixWorld();
        const { rows, cell } = pond;
        const down = new THREE.Vector3(0, -1, 0);
        // Also further out than the dungeon, for whoever looks at its edge.
        for (let row = -4; row < rows.length + 4; row++)
            for (let column = -4; column < 12; column++) {
                const value = rows[row]?.[column] ?? '#';
                const above = new THREE.Vector3((column + 0.5) * cell, 9, (row + 0.5) * cell);
                const hits = new THREE.Raycaster(above, down).intersectObjects(meshes);
                const isHidden = hits.some(
                    ({ object, point }) =>
                        point.y > WATER_LEVEL &&
                        !((object as THREE.Mesh).material as THREE.Material).transparent,
                );
                expect(isHidden, `${column}, ${row}`).toBe(value === '#');
            }
    });
});
