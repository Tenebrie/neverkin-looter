import * as THREE from 'three/webgpu';
import { cos, mix, positionGeometry, normalGeometry, sin, vec3 } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createLayer, four } from './instances.ts';

/**
 * Slugs of metal, on their way. `place` is the middle and the length. `aim` is where one points on the ground and
 * upwards, how thick it is, and how hot its front.
 */
export function createSlugs(scene: THREE.Scene) {
    const [place, aim] = [four('place'), four('aim')];
    const ahead = vec3(cos(aim.y).mul(cos(aim.x)), sin(aim.y), cos(aim.y).mul(sin(aim.x)));
    const up = vec3(
        sin(aim.y).mul(cos(aim.x)).negate(),
        cos(aim.y),
        sin(aim.y).mul(sin(aim.x)).negate(),
    );
    const aside = vec3(sin(aim.x).negate(), 0, cos(aim.x));
    const turn = (
        at: THREE.Node<'vec3'>,
        along: THREE.Node<'float'> | number,
        across: THREE.Node<'float'> | number,
    ) =>
        ahead
            .mul(at.y.mul(along))
            .add(up.mul(at.x.mul(across)))
            .add(aside.mul(at.z.mul(across)));

    const material = new THREE.MeshBasicNodeMaterial();
    material.positionNode = turn(positionGeometry, place.w, aim.z).add(place.xyz);
    // Lit from above, with a hard highlight along its back, as polished metal has.
    const facing = turn(normalGeometry, 0.4, 1).normalize();
    const above = facing.dot(vec3(0.25, 0.85, 0.46));
    const shine = above.max(0).pow(14);
    const steel = mix(vec3(0.05, 0.05, 0.06), vec3(0.5, 0.48, 0.46), ramp(-0.4, 1, above));
    const heat = ramp(0.05, 0.5, positionGeometry.y);
    material.colorNode = steel
        .add(vec3(1.4).mul(shine))
        .add(mix(four('main').xyz, four('hot').xyz, heat).mul(heat.mul(2.2)).mul(aim.w));

    const outline = [
        [0, -0.5],
        [0.8, -0.5],
        [1, -0.42],
        [1, 0.12],
        [0.82, 0.32],
        [0.45, 0.46],
        [0, 0.5],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const shape = new THREE.LatheGeometry(outline, 10);
    return createLayer(scene, shape, material, ['place', 'aim', 'hot', 'main'], 256);
}
