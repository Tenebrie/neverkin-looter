import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Content } from '../../../sim/content.ts';

/** A model made elsewhere, such as by `scripts/slackwaterKit.py`, ready to be merged as a part. */
export interface ModelFile {
    /** Not indexed, with a colour for each corner in `color` and how much it shines in `glow`. */
    shape: THREE.BufferGeometry;
    /** Places the file marks by name, such as where its light shines from. */
    marks: ReadonlyMap<string, THREE.Vector3>;
}

export type ModelFiles = ReadonlyMap<string, ModelFile>;

/** Every model file that the content names, each loaded once. */
export async function loadModelFiles({ props = {}, entities = {} }: Content): Promise<ModelFiles> {
    const names = new Set(
        [...Object.values(props), ...Object.values(entities)].flatMap(({ model }) =>
            model?.name === 'file' ? [model.file] : [],
        ),
    );
    const loader = new GLTFLoader();
    const loaded = await Promise.all(
        [...names].map(async (name) => {
            const { scene } = await loader.loadAsync(`models/${name}.glb`);
            return [name, readModelFile(scene)] as const;
        }),
    );
    return new Map(loaded);
}

/** One mesh and the empties around it, as they come out of a GLB. */
export function readModelFile(scene: THREE.Object3D): ModelFile {
    scene.updateMatrixWorld(true);
    const shapes: THREE.BufferGeometry[] = [];
    const marks = new Map<string, THREE.Vector3>();
    scene.traverse((child) => {
        if (child instanceof THREE.Mesh) {
            const found = child.geometry as THREE.BufferGeometry;
            const shape = found.index ? found.toNonIndexed() : found.clone();
            shape.applyMatrix4(child.matrixWorld);
            shapes.push(toPainted(shape));
        } else if (child !== scene && child.children.length === 0) {
            marks.set(child.name, child.getWorldPosition(new THREE.Vector3()));
        }
    });
    const [shape] = shapes;
    if (!shape || shapes.length > 1) throw new Error('A model file needs exactly one mesh');
    return { shape, marks };
}

/** Only where it is, its colour and its shine, the way merged parts have them. */
function toPainted(found: THREE.BufferGeometry): THREE.BufferGeometry {
    const position = found.getAttribute('position');
    const color = found.getAttribute('color');
    const glow = found.getAttribute('_glow');
    const count = position.count;
    const colors = new Float32Array(count * 3);
    const glows = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        colors[i * 3] = color ? color.getX(i) : 1;
        colors[i * 3 + 1] = color ? color.getY(i) : 1;
        colors[i * 3 + 2] = color ? color.getZ(i) : 1;
        glows[i] = glow ? glow.getX(i) : 0;
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', position.clone());
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    shape.setAttribute('glow', new THREE.BufferAttribute(glows, 1));
    return shape;
}
