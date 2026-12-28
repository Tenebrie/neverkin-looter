import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { createFour, createLayer, rgb, setFour, setRgb } from './instances.ts';

const createTestLayer = (capacity: number) =>
    createLayer(
        ...([
            new THREE.Group(),
            new THREE.PlaneGeometry(),
            new THREE.MeshBasicNodeMaterial(),
        ] as const),
        ...([['place', 'shine'], capacity] as const),
    );
const read = ({ mesh }: ReturnType<typeof createLayer>, name: string, count: number) => [
    ...mesh.geometry.getAttribute(`instance_${name}`).array.slice(0, count * 4),
];

it('keeps what each instance was given, though the same numbers are filled anew for the next', () => {
    const layer = createTestLayer(4);
    const [place, shine] = [createFour(), createFour()];
    for (const at of [1, 2])
        layer.add(setFour(place, at, 0, at, 1), setRgb(shine, 0xffffff, at, 0.5));
    layer.flush();
    expect(read(layer, 'place', 2)).toEqual([1, 0, 1, 1, 2, 0, 2, 1]);
    expect(read(layer, 'shine', 2)).toEqual([1, 1, 1, 0.5, 2, 2, 2, 0.5]);
});

it('leaves out what it has no room for', () => {
    const layer = createTestLayer(1);
    for (const at of [1, 2]) layer.add([at, at, at, at], rgb(0));
    layer.flush();
    expect(read(layer, 'place', 1)).toEqual([1, 1, 1, 1]);
});

it('is drawn once without any, to prepare its shader, and then only with some', () => {
    const layer = createTestLayer(2);
    const flush = () => {
        layer.flush();
        return layer.mesh.visible;
    };
    expect([flush(), flush()]).toEqual([true, false]);
    layer.add([1, 1, 1, 1], rgb(0));
    expect([flush(), flush()]).toEqual([true, false]);
});
