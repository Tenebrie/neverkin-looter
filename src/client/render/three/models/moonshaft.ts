import * as THREE from 'three/webgpu';
import { attribute, positionGeometry } from 'three/tsl';
import { createGlowingMaterial, tint } from '../instances.ts';
import type { BuiltModel } from '../modelParts.ts';

const HEIGHT = 9;
/** Half as wide and as deep as the light on the ground. Higher up it is narrower, as if through a hole in a roof. */
const FOOT = { width: 1.9, depth: 1.0 };
const NARROWER = 0.55;
/** How far north of its foot the hole is, and to the side. */
const LEAN = { x: -1.6, z: -2.4 };
const SIDES = 7;

let material: THREE.Material | undefined;

/** Brighter on some of its sides than on others, and gone before it reaches the sky. It never moves. */
function createMaterial(color: number) {
    const made = createGlowingMaterial();
    const up = positionGeometry.y.div(HEIGHT);
    made.colorNode = tint(color);
    made.opacityNode = up.oneMinus().max(0).pow(1.3).mul(attribute<'float'>('bright', 'float'));
    return made;
}

/** A shaft of moonlight that falls to the origin, through a roof that isn't drawn. */
export function createMoonshaft(color: number): NonNullable<BuiltModel['moving']> {
    // Kept for the next one, because preparing a shader is slow.
    material ??= createMaterial(color);
    const object = new THREE.Group();
    // One inside the other, so that its middle is brighter.
    const positions: number[] = [];
    const brights: number[] = [];
    for (const [size, brightness] of [
        [1, 0.1],
        [0.55, 0.12],
    ] as const) {
        const at = (side: number, isTop: boolean) => {
            const angle = (side / SIDES) * Math.PI * 2 + 0.3;
            const wide = size * (isTop ? NARROWER : 1);
            return [
                Math.cos(angle) * FOOT.width * wide + (isTop ? LEAN.x : 0),
                isTop ? HEIGHT : 0,
                Math.sin(angle) * FOOT.depth * wide + (isTop ? LEAN.z : 0),
            ];
        };
        for (let side = 0; side < SIDES; side++) {
            const [a, b] = [at(side, false), at(side + 1, false)];
            const [c, d] = [at(side + 1, true), at(side, true)];
            positions.push(...a, ...b, ...c, ...a, ...c, ...d);
            const shade = brightness * (0.6 + 0.8 * ((side * 0.618) % 1));
            for (let corner = 0; corner < 6; corner++) brights.push(shade);
        }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    shape.setAttribute('bright', new THREE.Float32BufferAttribute(brights, 1));
    const shaft = new THREE.Mesh(shape, material);
    shaft.renderOrder = 3;
    object.add(shaft);
    return { object, update() {} };
}
