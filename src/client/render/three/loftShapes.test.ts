import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createLoft, mirrorShape, paintShape, ramp } from './loftShapes.ts';

/** A box-like tube along x, two units long, closed flat at one end and pointed at the other. */
function createTube() {
    return createLoft(
        [
            { at: [-1, 0, 0], size: [0.5, 0.5] },
            { at: [0, 0, 0], size: [0.6, 0.4], below: 0.3 },
            { at: [1, 0, 0], size: [0.5, 0.5] },
        ],
        { sides: 4, start: 0, end: 0.5 },
    );
}

function getFaces(shape: THREE.BufferGeometry) {
    const position = shape.getAttribute('position');
    const normal = shape.getAttribute('normal');
    return Array.from({ length: position.count / 3 }, (_, face) => {
        const corners = [0, 1, 2].map((corner) =>
            new THREE.Vector3().fromBufferAttribute(position, face * 3 + corner),
        );
        const middle = corners.reduce((sum, corner) => sum.add(corner), new THREE.Vector3());
        return {
            middle: middle.divideScalar(3),
            normal: new THREE.Vector3().fromBufferAttribute(normal, face * 3),
        };
    });
}

describe('createLoft', () => {
    it('joins every ring to the next, and closes the ends', () => {
        // Two spans of four quads, and a fan of four at each end.
        expect(createTube().getAttribute('position').count / 3).toBe(2 * 4 * 2 + 4 + 4);
    });

    it('turns every face outwards', () => {
        for (const { middle, normal } of getFaces(createTube())) {
            const out = middle.clone();
            // Along the tube, out is away from its axis; at the ends, away from its middle.
            if (Math.abs(middle.x) < 0.95) out.x = 0;
            expect(normal.dot(out)).toBeGreaterThan(0);
        }
    });

    it('reaches further towards up than away from it, as the ring says', () => {
        const ys = getFaces(createTube()).map(({ middle }) => middle.y);
        const shape = createTube();
        shape.computeBoundingBox();
        expect(shape.boundingBox?.max.y).toBeCloseTo(0.6);
        expect(shape.boundingBox?.min.y).toBeCloseTo(-0.5);
        expect(Math.max(...ys)).toBeGreaterThan(-Math.min(...ys));
    });
});

describe('paintShape', () => {
    it('colours every corner, and varies faces by at most the given amount', () => {
        const shape = paintShape(createTube(), () => new THREE.Color(0.5, 0.25, 0.1), 0.1);
        const color = shape.getAttribute('color');
        expect(color.count).toBe(shape.getAttribute('position').count);
        for (let index = 0; index < color.count; index++) {
            const shift = color.getX(index) / 0.5;
            expect(shift).toBeGreaterThanOrEqual(0.9);
            expect(shift).toBeLessThanOrEqual(1.1);
            expect(color.getY(index) / 0.25).toBeCloseTo(shift);
        }
    });

    it('gives the three corners of a face the same variation', () => {
        const shape = paintShape(createTube(), () => new THREE.Color(1, 1, 1), 0.2);
        const color = shape.getAttribute('color');
        for (let face = 0; face < color.count; face += 3) {
            expect(color.getX(face + 1)).toBeCloseTo(color.getX(face));
            expect(color.getX(face + 2)).toBeCloseTo(color.getX(face));
        }
    });
});

describe('ramp', () => {
    it('goes smoothly from 0 to 1, either way round', () => {
        expect(ramp(0, 0, 1)).toBe(0);
        expect(ramp(0.5, 0, 1)).toBeCloseTo(0.5);
        expect(ramp(2, 0, 1)).toBe(1);
        expect(ramp(0, 1, 0)).toBe(1);
        expect(ramp(0.9, 1, 0)).toBeLessThan(0.1);
    });
});

it('mirrors a shape from right to left, with its faces still looking outwards', () => {
    const at = (z: number) => ({ at: [0, 0, z] as const, size: [0.1, 0.2] as const });
    const right = createLoft([at(0.5), at(0.8)], { sides: 5, start: 0, end: 0 });
    const colors = Array.from(right.getAttribute('position').array, (_, index) => index);
    right.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const left = mirrorShape(right.clone());
    left.computeBoundingBox();
    expect(left.boundingBox?.min.z).toBeCloseTo(-0.8);
    expect(left.boundingBox?.max.z).toBeCloseTo(-0.5);
    const given = left.getAttribute('normal').clone();
    // Worked out anew from the way around that each face goes.
    left.computeVertexNormals();
    const worked = left.getAttribute('normal');
    for (let index = 0; index < given.count; index++)
        expect(given.getZ(index)).toBeCloseTo(worked.getZ(index), 4);
    // Every corner keeps its own colour.
    const corner = (shape: THREE.BufferGeometry, index: number) =>
        [0, 1, 2].map((axis) => shape.getAttribute('position').getComponent(index, axis));
    for (let index = 0; index < given.count; index++) {
        const from = left.getAttribute('color').getX(index) / 3;
        const [x = 0, y = 0, z = 0] = corner(right, from);
        expect(corner(left, index)).toEqual([x, y, -z]);
    }
});
