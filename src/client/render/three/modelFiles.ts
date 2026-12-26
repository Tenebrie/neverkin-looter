import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Content } from '../../../sim/content.ts';

/** A model made elsewhere, such as by `scripts/slackwaterKit.py`, ready to be merged as a part. */
export interface ModelFile {
    /** Not indexed, with the attributes of painted parts, as `mergeParts` describes. */
    shape: THREE.BufferGeometry;
    /** Its panes of glass, if it has any, with the same attributes. They aren't in `shape`. */
    glass?: THREE.BufferGeometry;
    /**
     * Places the file marks by name: where its `light` shines from, where a `flame` burns, and where a
     * `person` belonging to it stands, which is only for whoever places people in `town.ts`.
     */
    marks: ReadonlyMap<string, THREE.Vector3>;
}

export type ModelFiles = ReadonlyMap<string, ModelFile>;

type NamesFiles = Pick<Content, 'props' | 'entities' | 'tilesets'>;

/** Every model file that the content names, once. */
export function listModelFiles({ props = {}, entities = {}, tilesets = {} }: NamesFiles): string[] {
    const models = [...Object.values(props), ...Object.values(entities)].flatMap(({ model }) =>
        model?.name === 'file' ? [model.file] : [],
    );
    const walls = Object.values(tilesets).flatMap((tileset) =>
        [...tileset.walls.pieces, ...(tileset.water?.edge.pieces ?? [])].map(({ file }) => file),
    );
    return [...new Set([...models, ...walls])];
}

/**
 * Loads every model file that the content names. Those that are missing or broken are left out with a
 * warning, and whatever needs them draws something plain instead.
 */
export async function loadModelFiles(content: NamesFiles): Promise<ModelFiles> {
    const loader = new GLTFLoader();
    const loaded = await Promise.all(
        listModelFiles(content).map(async (name) => {
            try {
                const { scene } = await loader.loadAsync(`models/${name}.glb`);
                return [[name, readModelFile(scene)] as const];
            } catch (error) {
                console.warn(`The model file ${name} couldn't be loaded`, error);
                return [];
            }
        }),
    );
    return new Map(loaded.flat());
}

/** One mesh and the empties around it, as they come out of a GLB. */
export function readModelFile(scene: THREE.Object3D): ModelFile {
    scene.updateMatrixWorld(true);
    const shapes: ReturnType<typeof splitGlass>[] = [];
    const marks = new Map<string, THREE.Vector3>();
    scene.traverse((child) => {
        if (child instanceof THREE.Mesh) {
            const found = child.geometry as THREE.BufferGeometry;
            const shape = found.index ? found.toNonIndexed() : found.clone();
            shape.applyMatrix4(child.matrixWorld);
            shapes.push(splitGlass(shape));
        } else if (child !== scene && child.children.length === 0) {
            marks.set(child.name, child.getWorldPosition(new THREE.Vector3()));
        }
    });
    const [parts] = shapes;
    if (!parts || shapes.length > 1) throw new Error('A model file needs exactly one mesh');
    return { ...parts, marks };
}

/** The faces that `_glass` marks, apart from the others. */
function splitGlass(found: THREE.BufferGeometry): Pick<ModelFile, 'shape' | 'glass'> {
    const panes = found.getAttribute('_glass') as THREE.BufferAttribute | undefined;
    if (!panes) return { shape: toPainted(found) };
    const take = (isGlass: boolean) => {
        const corners = Array.from({ length: panes.count }, (_, corner) => corner).filter(
            (corner) => panes.getX(corner) > 0.5 === isGlass,
        );
        const some = found.clone();
        some.setIndex(corners);
        return toPainted(some.toNonIndexed());
    };
    return { shape: take(false), glass: take(true) };
}

/** Only where it is and how it is painted, the way merged parts have it. */
function toPainted(found: THREE.BufferGeometry): THREE.BufferGeometry {
    const position = found.getAttribute('position');
    const read = (name: string, size: number, fallback: number) => {
        const from = found.getAttribute(name);
        const values = new Float32Array(position.count * size);
        for (let i = 0; i < position.count; i++) {
            for (let c = 0; c < size; c++) {
                values[i * size + c] = from ? from.getComponent(i, c) : fallback;
            }
        }
        return new THREE.BufferAttribute(values, size);
    };
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', position.clone());
    shape.setAttribute('color', read('color', 3, 1));
    shape.setAttribute('glow', read('_glow', 1, 0));
    shape.setAttribute('pivot', read('_pivot', 3, 0));
    const sway = read('_sway', 1, 0);
    const pace = read('_pace', 1, 0);
    const ripple = read('_ripple', 1, 1);
    const swayAndPace = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
        swayAndPace[i * 3] = sway.getX(i);
        swayAndPace[i * 3 + 1] = pace.getX(i);
        swayAndPace[i * 3 + 2] = ripple.getX(i);
    }
    shape.setAttribute('sway', new THREE.BufferAttribute(swayAndPace, 3));
    const wet = read('_wet', 1, 0);
    const metal = read('_metal', 1, 0);
    const surface = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
        surface[i * 2] = wet.getX(i);
        surface[i * 2 + 1] = metal.getX(i);
    }
    shape.setAttribute('surface', new THREE.BufferAttribute(surface, 2));
    return shape;
}
