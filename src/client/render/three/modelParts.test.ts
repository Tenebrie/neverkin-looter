import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { createPlace, mergeParts } from './modelParts.ts';

/** A painted triangle that hangs from a point above it, as a model file gives it. */
function createHangingTriangle(): THREE.BufferGeometry {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3),
    );
    shape.setAttribute('color', new THREE.Float32BufferAttribute(new Array(9).fill(1), 3));
    shape.setAttribute('glow', new THREE.Float32BufferAttribute([0, 0, 0], 1));
    shape.setAttribute('pivot', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0, 0, 2, 0], 3));
    shape.setAttribute(
        'sway',
        new THREE.Float32BufferAttribute([0.1, 1, 1, 0.1, 1, 1, 0.1, 1, 1], 3),
    );
    shape.setAttribute('surface', new THREE.Float32BufferAttribute(new Array(6).fill(0), 2));
    return shape;
}

it('moves what painted bits hang from along with them', () => {
    const place = new THREE.Matrix4().makeTranslation(5, 0, -3);

    const merged = mergeParts([
        { part: { shape: createHangingTriangle(), color: 0, painted: true }, place },
    ]);

    expect([...merged.getAttribute('pivot').array]).toEqual([5, 2, -3, 5, 2, -3, 5, 2, -3]);
    expect([...merged.getAttribute('sway').array]).toEqual(
        [0.1, 1, 1, 0.1, 1, 1, 0.1, 1, 1].map(Math.fround),
    );
});

it('lets drawn parts neither sway, get wet nor be metal, so they merge with painted ones', () => {
    const merged = mergeParts([
        {
            part: { shape: createHangingTriangle(), color: 0, painted: true },
            place: new THREE.Matrix4(),
        },
        { part: { shape: new THREE.BoxGeometry(), color: 0xff0000 }, place: new THREE.Matrix4() },
    ]);

    const sway = [...merged.getAttribute('sway').array];
    const surface = [...merged.getAttribute('surface').array];
    expect(sway.slice(9).every((value) => value === 0)).toBe(true);
    expect(surface.every((value) => value === 0)).toBe(true);
    expect(sway.length).toBe(merged.getAttribute('position').count * 3);
});

it('keeps the normals and the grain of covered parts, and turns the normals along', () => {
    const shape = createHangingTriangle();
    shape.deleteAttribute('glow');
    // Rounded: its corners face other ways than the face does.
    shape.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 3, 0, 0, 1], 2));
    const part = { shape, color: 0, painted: true, covered: true };

    const merged = mergeParts([{ part, place: createPlace({ x: 4, y: 0 }, Math.PI / 2, 1.3) }]);

    const normals = [...merged.getAttribute('normal').array].map((value) => Math.round(value));
    expect(normals.map((value) => value + 0)).toEqual([0, 0, -1, 0, 0, -1, 0, 1, 0]);
    expect([...merged.getAttribute('uv').array]).toEqual([0, 0, 3, 0, 0, 1]);
});
