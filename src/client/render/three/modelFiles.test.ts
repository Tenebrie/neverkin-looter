import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { readModelFile } from './modelFiles.ts';
import { buildStillModel } from './stillModels.ts';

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

it('reads how bits sway, how wet they get and what is metal, and nothing of it without them', () => {
    const swaying = createLoadedTriangle(true);
    swaying.setAttribute('_sway', new THREE.Float32BufferAttribute([0, 0.1, 0.1], 1));
    swaying.setAttribute('_pace', new THREE.Float32BufferAttribute([0, 0.5, 0.5], 1));
    swaying.setAttribute('_ripple', new THREE.Float32BufferAttribute([0, 0, 1], 1));
    swaying.setAttribute(
        '_pivot',
        new THREE.Float32BufferAttribute([0, 0, 0, 1, 3, 0, 1, 3, 0], 3),
    );
    swaying.setAttribute('_wet', new THREE.Float32BufferAttribute([0.5, 1, 0], 1));
    swaying.setAttribute('_metal', new THREE.Float32BufferAttribute([1, 1, 0], 1));
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(swaying));

    const { shape } = readModelFile(scene);

    expect([...shape.getAttribute('sway').array]).toEqual(
        [0, 0, 0, 0.1, 0.5, 0, 0.1, 0.5, 1].map(Math.fround),
    );
    expect([...shape.getAttribute('pivot').array]).toEqual([0, 0, 0, 1, 3, 0, 1, 3, 0]);
    expect([...shape.getAttribute('surface').array]).toEqual([0.5, 1, 1, 1, 0, 0]);

    const still = new THREE.Group();
    still.add(new THREE.Mesh(createLoadedTriangle(true)));
    const { shape: plain } = readModelFile(still);
    // It would ripple, if it swayed at all.
    expect([...plain.getAttribute('sway').array]).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
    expect([...plain.getAttribute('pivot').array]).toEqual(new Array(9).fill(0));
    expect([...plain.getAttribute('surface').array]).toEqual(new Array(6).fill(0));
});

it('takes note of where a person will stand, and draws nothing there', () => {
    const scene = new THREE.Group();
    const person = new THREE.Object3D();
    person.name = 'person';
    person.position.set(1, 0, -0.5);
    scene.add(new THREE.Mesh(createLoadedTriangle(true)), person);

    const files = new Map([['counter', readModelFile(scene)]]);
    const model = { name: 'file', file: 'counter', color: 0xffffff } as const;
    const built = buildStillModel(model, () => 0, {
        files,
        createMaterial: () => new THREE.MeshStandardNodeMaterial(),
    });

    expect(files.get('counter')?.marks.get('person')?.toArray()).toEqual([1, 0, -0.5]);
    expect(built.parts).toHaveLength(1);
    expect(built.parts?.[0]?.shape.getAttribute('position').count).toBe(3);
    expect(built.moving).toBeUndefined();
});
