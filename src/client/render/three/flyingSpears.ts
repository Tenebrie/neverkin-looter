import * as THREE from 'three/webgpu';
import { cos, mix, normalGeometry, normalize, positionGeometry, sin, vec3 } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createLayer, four } from './instances.ts';

/**
 * Magic spears, in the air or stuck in someone. `place` is the middle and the length. `aim` is the
 * direction on the ground, how far it points up, the thickness and the brightness.
 */
export const createFlyingSpears = (scene: THREE.Scene) =>
    createShafts(scene, [
        [0, -0.5],
        [0.3, -0.48],
        [0.3, 0.25],
        [1, 0.3],
        [0, 0.5],
    ]);

/** The same, but thick at the bottom and tapering to a point. */
export const createThornShafts = (scene: THREE.Scene) =>
    createShafts(scene, [
        [0, -0.5],
        [1, -0.5],
        [0.8, -0.15],
        [0.45, 0.2],
        [0, 0.5],
    ]);

/** What the paint of a shaft goes by: which way its surface faces, and where along it that is, from -0.5 to 0.5. */
interface Shaft {
    along: THREE.Node<'float'>;
    normal: THREE.Node<'vec3'>;
}

/** Lit by itself, with a blade that is brighter than the rest. */
const paintMagic = ({ along }: Shaft): THREE.Node<'vec3'> => {
    const shaft = four('main').xyz.mul(ramp(-0.5, 0.25, along).mul(0.7).add(0.25));
    return mix(shaft, four('hot').xyz.mul(1.6), ramp(0.24, 0.3, along));
};

/**
 * Pointed things that fly, and hide what is behind them. `outline` is how wide they are along their length, from
 * -0.5 to 0.5. `place` is the middle and the length. `aim` is the direction on the ground, how far it points up,
 * the thickness and the brightness.
 */
export function createShafts(
    scene: THREE.Scene,
    outline: readonly (readonly [number, number])[],
    {
        sides = 6,
        paint = paintMagic,
        capacity = 768,
    }: { sides?: number; paint?: typeof paintMagic; capacity?: number } = {},
) {
    const place = four('place');
    const aim = four('aim');
    const [cosYaw, sinYaw, cosPitch, sinPitch] = [cos(aim.x), sin(aim.x), cos(aim.y), sin(aim.y)];
    const ahead = vec3(cosPitch.mul(cosYaw), sinPitch, cosPitch.mul(sinYaw));
    const up = vec3(sinPitch.mul(cosYaw).negate(), cosPitch, sinPitch.mul(sinYaw).negate());
    const aside = vec3(sinYaw.negate(), 0, cosYaw);
    /** Stretches it to its length and thickness, and turns it. */
    const turn = (x: THREE.Node<'float'>, y: THREE.Node<'float'>, z: THREE.Node<'float'>) =>
        ahead.mul(y).add(up.mul(x)).add(aside.mul(z));

    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    material.positionNode = turn(
        positionGeometry.x.mul(aim.z),
        positionGeometry.y.mul(place.w),
        positionGeometry.z.mul(aim.z),
    ).add(place.xyz);
    const { x, y, z } = normalGeometry;
    const normal = normalize(turn(x, y.mul(aim.z).div(place.w.max(0.001)), z).add(0.0001));
    material.colorNode = paint({ along: positionGeometry.y, normal }).mul(aim.w);

    const points = outline.map(([x, y]) => new THREE.Vector2(x, y));
    const shape = new THREE.LatheGeometry(points, sides);
    return createLayer(scene, shape, material, ['place', 'aim', 'hot', 'main'], capacity);
}
