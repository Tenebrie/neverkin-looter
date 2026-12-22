import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { readModelFile } from './modelFiles.ts';

/** A triangle as GLTFLoader gives it: indexed, with colours in four channels, and its glow. */
function createLoadedTriangle(withColors: boolean): THREE.BufferGeometry {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3),
    );
    if (withColors) {
        const colors = [0.5, 0.25, 0.125, 1, 0.5, 0.25, 0.125, 1, 1, 1, 1, 1];
        shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
        shape.setAttribute('_glow', new THREE.Float32BufferAttribute([0, 0, 2], 1));
    }
    shape.setIndex([0, 1, 2]);
    return shape;
}

it('reads a mesh as painted parts have it, and the places the file marks', () => {
    const scene = new THREE.Group();
    const mesh = new THREE.Mesh(createLoadedTriangle(true));
    mesh.position.set(0, 2, 0);
    const light = new THREE.Object3D();
    light.name = 'light';
    light.position.set(0.5, 2.5, 0);
    scene.add(mesh, light);

    const { shape, marks } = readModelFile(scene);

    expect(shape.index).toBeNull();
    expect([...shape.getAttribute('position').array]).toEqual([0, 2, 0, 1, 2, 0, 0, 3, 0]);
    expect([...shape.getAttribute('color').array]).toEqual([
        0.5, 0.25, 0.125, 0.5, 0.25, 0.125, 1, 1, 1,
    ]);
    expect([...shape.getAttribute('glow').array]).toEqual([0, 0, 2]);
    expect(marks.get('light')?.toArray()).toEqual([0.5, 2.5, 0]);
});

it('paints a mesh without colours white, and lets nothing of it shine', () => {
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(createLoadedTriangle(false)));

    const { shape, marks } = readModelFile(scene);

    expect([...shape.getAttribute('color').array]).toEqual(new Array(9).fill(1));
    expect([...shape.getAttribute('glow').array]).toEqual([0, 0, 0]);
    expect(marks.size).toBe(0);
});

it('takes only one mesh from a file', () => {
    const scene = new THREE.Group();
    scene.add(
        new THREE.Mesh(createLoadedTriangle(true)),
        new THREE.Mesh(createLoadedTriangle(true)),
    );

    expect(() => readModelFile(scene)).toThrow('exactly one mesh');
});
