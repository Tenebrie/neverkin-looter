import * as THREE from 'three/webgpu';
import { attribute, vec3 } from 'three/tsl';

export type Four = readonly [number, number, number, number];
/**
 * One that is filled anew for each instance, by `setFour` or `setRgb`, where there are hundreds of them in every frame.
 * A layer copies what it is given.
 */
export type ReusedFour = [number, number, number, number];

export const createFour = (): ReusedFour => [0, 0, 0, 0];

export function setFour(out: ReusedFour, x: number, y: number, z: number, w: number): Four {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    out[3] = w;
    return out;
}

/** Prefixed, because shader languages reserve many ordinary words. */
const inShader = (name: string) => `instance_${name}`;

/** Reads one group of an instance's numbers in a shader. */
export const four = (name: string) => attribute(inShader(name), 'vec4');

/**
 * Shows something only while there is any of it, but always the first time, however little there is. That way its shader is
 * ready before anyone needs it, instead of causing a hitch. What is out of sight still costs three.js as much
 * work in every frame as what is seen.
 */
export function createPresence(mesh: THREE.Object3D): (isThere: boolean) => void {
    let isPrepared = false;
    return (isThere) => {
        mesh.visible = isThere || !isPrepared;
        isPrepared = true;
    };
}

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
    const arrays = groups.map(({ array }) => array);
    /** Runs thousands of times per frame, so it must not leave anything behind to be cleared away. */
    const writeGroup = (group: number, index: number, value: Four): void => {
        const array = arrays[group];
        if (!array) return;
        const at = index * 4;
        array[at] = value[0];
        array[at + 1] = value[1];
        array[at + 2] = value[2];
        array[at + 3] = value[3];
    };
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    parent.add(mesh);
    const setPresence = createPresence(mesh);

    return {
        mesh,
        capacity,
        write(index: number, values: readonly Four[]): void {
            values.forEach((value, group) => writeGroup(group, index, value));
        },
        writeGroup,
        /** Sends changed instances to the GPU. */
        upload(first: number, count: number): void {
            for (const group of groups) {
                group.addUpdateRange(first * 4, count * 4);
                group.needsUpdate = true;
            }
        },
        /** Call every frame. An instance of all zeros must be invisible, as one is drawn the first time, see `createPresence`. */
        show(count: number): void {
            setPresence(count > 0);
            geometry.instanceCount = Math.max(1, count);
        },
    };
}

/** Instances that are listed anew every frame. Without any, nothing is drawn after the first time. */
export function createLayer(...options: Parameters<typeof createInstances>) {
    const instances = createInstances(...options);
    const nothing: Four[] = options[3].map(() => [0, 0, 0, 0]);
    let count = 0;
    return {
        mesh: instances.mesh,
        /** One for each group. Not a list of any length, which would be made anew for every instance. */
        add(a: Four, b?: Four, c?: Four, d?: Four, e?: Four, f?: Four, g?: Four): void {
            if (count >= instances.capacity) return;
            instances.writeGroup(0, count, a);
            if (b) instances.writeGroup(1, count, b);
            if (c) instances.writeGroup(2, count, c);
            if (d) instances.writeGroup(3, count, d);
            if (e) instances.writeGroup(4, count, e);
            if (f) instances.writeGroup(5, count, f);
            if (g) instances.writeGroup(6, count, g);
            count++;
        },
        /** Draws what was added since the last call. */
        flush(): void {
            instances.show(count);
            if (!instances.mesh.visible) return;
            if (count === 0) instances.write(0, nothing);
            instances.upload(0, Math.max(1, count));
            count = 0;
        },
    };
}

const colors = new Map<number, THREE.Color>();

/** Linear red, green and blue, and one more number to go with them. */
export const rgb = (hex: number, brightness = 1, extra = 0): Four =>
    setRgb(createFour(), hex, brightness, extra);

/** The same, into one that is reused. */
export function setRgb(out: ReusedFour, hex: number, brightness = 1, extra = 0): Four {
    let color = colors.get(hex);
    if (!color) {
        color = new THREE.Color(hex);
        colors.set(hex, color);
    }
    return setFour(out, color.r * brightness, color.g * brightness, color.b * brightness, extra);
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
        // Light adds up to the same in any order, so there is no need to draw the backs before the fronts.
        forceSinglePass: true,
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
