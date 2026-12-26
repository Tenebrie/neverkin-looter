import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { createIceShape } from './iceBlocks.ts';

const shape = createIceShape();
const [points, normals, pieces] = ['position', 'normal', 'piece'].map((name) =>
    shape.getAttribute(name),
) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];

it('stands on the ground, about as high and wide as it is told', () => {
    const { min, max } = new THREE.Box3().setFromBufferAttribute(points);
    expect(min.y).toBeCloseTo(0);
    expect(max.y).toBeGreaterThan(0.85);
    expect(max.y).toBeLessThanOrEqual(1);
    for (const side of [max.x, max.z, -min.x, -min.z]) {
        expect(side).toBeGreaterThan(0.7);
        expect(side).toBeLessThan(1.6);
    }
});

it('has a direction for every spot, and breaks into whole triangles', () => {
    const names = new Set<string>();
    for (let i = 0; i < points.count; i++) {
        const normal = new THREE.Vector3().fromBufferAttribute(normals, i);
        expect(normal.length()).toBeCloseTo(1);
        const name = [pieces.getX(i), pieces.getY(i), pieces.getZ(i)].join();
        const first = i - (i % 3);
        expect(name).toBe([pieces.getX(first), pieces.getY(first), pieces.getZ(first)].join());
        names.add(name);
    }
    expect(names.size).toBeGreaterThan(12);
});
