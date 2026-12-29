import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Content } from '../../../sim/content.ts';
import type { SurfaceName } from './surfaces.ts';
import { SURFACES } from './surfaces.ts';

/** A model made elsewhere, such as by `scripts/slackwaterKit.py`, ready to be merged as a part. */
export interface ModelFile {
    /** Not indexed, with the attributes of painted parts, as `mergeParts` describes. */
    shape: THREE.BufferGeometry;
    /** Its panes of glass, if it has any, with the same attributes. They aren't in `shape`. */
    glass?: THREE.BufferGeometry;
    /**
     * What of it is made of the shared surfaces, if anything, which isn't in `shape` either: with the same attributes but
     * `glow`, its own normals, its `uv` in metres, and `weathering`: which surface it is, how strongly that shows,
     * from 0 to 1, how damp it is, and the last of its edges. The first two are in `surface`, see `roundEdges`.
     */
    covered?: THREE.BufferGeometry;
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

/** One mesh and the empties around it, as they come out of a GLB. What is made of a shared surface is a mesh of its own. */
export function readModelFile(scene: THREE.Object3D): ModelFile {
    scene.updateMatrixWorld(true);
    const shapes: ReturnType<typeof splitGlass>[] = [];
    const covered: THREE.BufferGeometry[] = [];
    const marks = new Map<string, THREE.Vector3>();
    scene.traverse((child) => {
        if (child instanceof THREE.Mesh) {
            const found = child.geometry as THREE.BufferGeometry;
            const shape = found.index ? found.toNonIndexed() : found.clone();
            shape.applyMatrix4(child.matrixWorld);
            const { name } = child.material as THREE.Material;
            const surface = SURFACES.indexOf(name as SurfaceName);
            if (surface >= 0) covered.push(toCovered(shape, surface));
            else shapes.push(splitGlass(shape));
        } else if (child !== scene && child.children.length === 0) {
            marks.set(child.name, child.getWorldPosition(new THREE.Vector3()));
        }
    });
    const [parts] = shapes;
    if (!parts || shapes.length > 1) throw new Error('A model file needs exactly one mesh');
    return { ...parts, ...(covered.length > 0 && { covered: mergeGeometries(covered) }), marks };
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

/** Reads an attribute with only so many numbers for each corner, or fills it with the same one if there is none. */
function createAttributeReader(found: THREE.BufferGeometry) {
    const { count } = found.getAttribute('position');
    return (name: string, size: number, fallback: number) => {
        const from = found.getAttribute(name);
        const values = new Float32Array(count * size);
        for (let i = 0; i < count; i++) {
            for (let c = 0; c < size; c++) {
                values[i * size + c] = from ? from.getComponent(i, c) : fallback;
            }
        }
        return new THREE.BufferAttribute(values, size);
    };
}

/** What is made of the surface with this number in `SURFACES`, see `ModelFile.covered`. */
function toCovered(found: THREE.BufferGeometry, surface: number): THREE.BufferGeometry {
    const read = createAttributeReader(found);
    const shape = toPainted(found);
    // Nothing of it shines, and WebGPU takes only eight attributes at once.
    shape.deleteAttribute('glow');
    if (!found.hasAttribute('normal')) found.computeVertexNormals();
    shape.setAttribute('normal', read('normal', 3, 0));
    shape.setAttribute('uv', read('uv', 2, 0));
    const strength = read('_strength', 1, 1);
    const damp = read('_damp', 1, 0);
    // Whatever says nothing about its edges is a metre away from any.
    const edges = read('_edges', 3, 1);
    const wetAndMetal = shape.getAttribute('surface');
    const weathering = new Float32Array(strength.count * 4);
    const packed = new Float32Array(strength.count * 4);
    for (let i = 0; i < strength.count; i++) {
        weathering.set([surface, strength.getX(i), damp.getX(i), edges.getZ(i)], i * 4);
        const wet = [wetAndMetal.getX(i), wetAndMetal.getY(i)] as const;
        packed.set([...wet, edges.getX(i), edges.getY(i)], i * 4);
    }
    shape.setAttribute('weathering', new THREE.BufferAttribute(weathering, 4));
    shape.setAttribute('surface', new THREE.BufferAttribute(packed, 4));
    return shape;
}

/** Only where it is and how it is painted, the way merged parts have it. */
function toPainted(found: THREE.BufferGeometry): THREE.BufferGeometry {
    const position = found.getAttribute('position');
    const read = createAttributeReader(found);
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
