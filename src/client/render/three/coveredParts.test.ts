import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { Worn } from './coveredParts.ts';
import { fillLimb, findHem, showFeathers } from './coveredParts.ts';

const BARE: Worn = { covers: [], shapes: [], hem: Infinity };
/** A small face that stands off a limb at a height, ahead of it or behind. */
const createFeather = (y: number, x = 0.06) => {
    const shape = new THREE.BufferGeometry();
    const corners = [x, y, 0, x, y - 0.04, 0.01, x, y - 0.04, -0.01];
    return shape.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
};
const [high, middle, low] = [createFeather(-0.05), createFeather(-0.2), createFeather(-0.35)];
const all = [high, middle, low];
/** A tube around a limb, from one height to another. */
const createTube = (radius: number, from: number, to: number) =>
    new THREE.CylinderGeometry(radius, radius, to - from, 24).translate(0, (from + to) / 2, 0);
const white = new THREE.Color(0xffffff);

it('has feathers everywhere on someone who wears nothing', () => {
    expect(showFeathers(all, BARE)).toEqual(all);
});

it('hides those under a hem, and shows those below it', () => {
    expect(showFeathers(all, { ...BARE, hem: -0.3 })).toEqual([low]);
});

it('hides those inside of what lies around a limb, and shows those outside of it', () => {
    const cuff = createTube(0.08, -0.28, -0.15);
    expect(showFeathers(all, { ...BARE, shapes: [cuff] })).toEqual([high, low]);
    const tight = createTube(0.05, -0.28, -0.15);
    expect(showFeathers(all, { ...BARE, shapes: [tight] })).toEqual(all);
});

it('hides those where a garment is painted on', () => {
    const paint = ({ y }: THREE.Vector3) => (y > -0.25 ? white : undefined);
    expect(showFeathers(all, { ...BARE, covers: [paint] })).toEqual([low]);
});

it('is slim under clothes, and full below their hem', () => {
    const [slim, full] = [0.05, 0.1].map((radius) =>
        new THREE.CylinderGeometry(radius, radius, 0.4, 8, 4, true)
            .translate(0, -0.2, 0)
            .toNonIndexed(),
    ) as [THREE.BufferGeometry, THREE.BufferGeometry];
    const position = fillLimb(slim, full, { ...BARE, hem: -0.2 }).getAttribute('position');
    for (let index = 0; index < position.count; index++) {
        const wide = Math.hypot(position.getX(index), position.getZ(index));
        expect(wide).toBeCloseTo(position.getY(index) > -0.21 ? 0.05 : 0.1);
    }
});

it('finds the lowest hem, of clothes and of whatever else hangs there', () => {
    const row = { front: 0.1, back: 0.1, side: 0.1 };
    const skirt = {
        ...{ from: 0, to: 6, columns: 8, paint: () => white },
        rows: [
            { ...row, y: 0.1 },
            { ...row, y: -0.2 },
        ],
    };
    expect(findHem([], [])).toBe(Infinity);
    expect(findHem([skirt], [])).toBeCloseTo(-0.2);
    expect(findHem([{ ...skirt, hem: () => 0.1 }], [])).toBeCloseTo(-0.3);
    expect(findHem([skirt], [new THREE.Vector3(0, -0.5, 0)])).toBeCloseTo(-0.5);
});
