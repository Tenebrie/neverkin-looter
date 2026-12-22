import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';

/**
 * How bright the beating parts of a material are, see `addSharedShine`. One node for all, which
 * reads the material that is being drawn.
 */
const beat = uniform(1).onObjectUpdate(({ material }) => {
    const value: unknown = material?.userData['beat'];
    return typeof value === 'number' ? value : 1;
});

/** What each kind of shine looks like, on top of each kind of light from the lamps around. */
const shared = new Map<THREE.Node | null, Map<string, THREE.Node<'vec3'>>>();

/**
 * Lets a material shine by itself, on top of how the fixed lights reach it, see `createActorModel`.
 * Everything of the same `kind` shares its shader: with nodes of its own, three.js would work that
 * out anew for every monster, which is a noticeable pause when many appear at once. So whatever
 * `create` uses must follow from `kind`.
 *
 * Returns how bright its beating parts are, to change it as it moves.
 */
export function addSharedShine(
    material: THREE.MeshStandardNodeMaterial,
    kind: string,
    create: (beat: THREE.Node<'float'>) => THREE.Node<'vec3'>,
): { value: number } {
    const lit = material.emissiveNode as THREE.Node<'vec3'> | null;
    const kinds = shared.get(lit) ?? new Map<string, THREE.Node<'vec3'>>();
    shared.set(lit, kinds);
    let shine = kinds.get(kind);
    if (!shine) {
        const own = create(beat);
        shine = lit ? own.add(lit) : own;
        kinds.set(kind, shine);
    }
    material.emissiveNode = shine;
    const { userData } = material;
    userData['beat'] = 1;
    return {
        get value() {
            return userData['beat'] as number;
        },
        set value(next) {
            userData['beat'] = next;
        },
    };
}
