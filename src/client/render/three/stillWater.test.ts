import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createMirrored, findShores, WATER_LEVEL } from './stillWater.ts';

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
});
