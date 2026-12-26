import * as THREE from 'three/webgpu';
import { attribute, vec3 } from 'three/tsl';

export type Four = readonly [number, number, number, number];

/** Prefixed, because shader languages reserve many ordinary words. */
const inShader = (name: string) => `instance_${name}`;

/** Reads one group of an instance's numbers in a shader. */
export const four = (name: string) => attribute(inShader(name), 'vec4');

/**
 * Many copies of a shape, drawn at once. Each has a few groups of four numbers, which the material
 * reads with `four`.
 */
export function createInstances(
    parent: THREE.Object3D,
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    names: readonly string[],
    capacity: number,
) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(shape.index);
    for (const [name, values] of Object.entries(shape.attributes)) {
        geometry.setAttribute(name, values);
    }
    // Not marked as dynamic: three.js would then send every buffer in full, every frame.
    const groups = names.map((name) => {
        const group = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
        geometry.setAttribute(inShader(name), group);
        return group;
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    parent.add(mesh);

    return {
        mesh,
        capacity,
        write(index: number, values: readonly Four[]): void {
            for (const [i, value] of values.entries()) groups[i]?.array.set(value, index * 4);
        },
        /** Sends changed instances to the GPU. */
        upload(first: number, count: number): void {
            for (const group of groups) {
                group.addUpdateRange(first * 4, count * 4);
                group.needsUpdate = true;
            }
        },
        /**
         * An instance of all zeros must be invisible, and one is always drawn. That way shaders are
         * ready before the first effect needs them, instead of causing a hitch.
         */
        show(count: number): void {
            geometry.instanceCount = Math.max(1, count);
        },
    };
}

/** Instances that are listed anew every frame. Without any, nothing is drawn after the first time. */
export function createLayer(...options: Parameters<typeof createInstances>) {
    const instances = createInstances(...options);
    const nothing: Four[] = options[3].map(() => [0, 0, 0, 0]);
    let count = 0;
    let isPrepared = false;
    return {
        mesh: instances.mesh,
        add(...values: Four[]): void {
            if (count < instances.capacity) instances.write(count++, values);
        },
        /** Draws what was added since the last call. */
        flush(): void {
            instances.mesh.visible = count > 0 || !isPrepared;
            if (!instances.mesh.visible) return;
            isPrepared = true;
            if (count === 0) instances.write(0, nothing);
            instances.upload(0, Math.max(1, count));
            instances.show(count);
            count = 0;
        },
    };
}

const colors = new Map<number, THREE.Color>();

/** Linear red, green and blue, and one more number to go with them. */
export function rgb(hex: number, brightness = 1, extra = 0): Four {
    let color = colors.get(hex);
    if (!color) {
        color = new THREE.Color(hex);
        colors.set(hex, color);
    }
    return [color.r * brightness, color.g * brightness, color.b * brightness, extra];
}

/** A fixed colour, for use in a shader. */
export function tint(hex: number): THREE.Node<'vec3'> {
    const [r, g, b] = rgb(hex);
    return vec3(r, g, b);
}

/** Adds light to whatever is behind it. */
export const createGlowingMaterial = () =>
    new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });

/**
 * Lies between glowing and see-through: its light is added in full, and it hides as much of what is behind it as
 * its opacity says. So it reads as cloth or fire on bright ground, and as light on dark ground.
 */
export const createSheerMaterial = () =>
    new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
    });
