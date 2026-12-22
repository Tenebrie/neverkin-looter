import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { createWallMerger, groupByArea } from './wallShapes.ts';

const brick = { file: 'brick', weight: 1 };
const wide = { file: 'wide', weight: 1, cells: 2 };

const measure = (shape: THREE.BufferGeometry) => {
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox ?? new THREE.Box3();
    return [...min.toArray(), ...max.toArray()].map((value) => Math.round(value * 100) / 100);
};

it('fills the place of a wall whose model is missing, on whichever side of the floor', () => {
    const merge = createWallMerger(new Map(), 2);
    expect(measure(merge([{ piece: brick, x: 5, z: 4, quarters: 0 }]))).toEqual([
        4, 0, 3.5, 6, 2.3, 4,
    ]);
    expect(measure(merge([{ piece: wide, x: 4, z: 6, quarters: 1 }]))).toEqual([
        3.5, 0, 4, 4, 2.3, 8,
    ]);
    expect(measure(merge([{ piece: brick, x: 5, z: 4, quarters: 2 }]))).toEqual([
        4, 0, 4, 6, 2.3, 4.5,
    ]);
    expect(measure(merge([{ piece: brick, x: 4, z: 5, quarters: 3 }]))).toEqual([
        4, 0, 4, 4.5, 2.3, 6,
    ]);
});

it('reads the light of a wall in front of it', () => {
    const merge = createWallMerger(new Map(), 2);
    for (const [quarters, axis, expected] of [
        [0, 1, 4.7],
        [1, 0, 5.7],
        [2, 1, 3.3],
        [3, 0, 4.3],
    ] as const) {
        const before = merge([{ piece: brick, x: 5, z: 4, quarters }]).getAttribute('before');
        for (let i = 0; i < before.count; i++)
            expect(before.getComponent(i, axis)).toBeCloseTo(expected, 5);
    }
});

it('puts every wall in one area', () => {
    const placed = Array.from({ length: 40 }, (_, i) => ({
        piece: brick,
        x: i * 2 + 1,
        z: (i % 3) * 10,
        quarters: 0,
    }));
    const areas = groupByArea(placed);
    expect(areas.length).toBeGreaterThan(4);
    expect(new Set(areas.flat())).toEqual(new Set(placed));
    expect(areas.flat()).toHaveLength(placed.length);
});
