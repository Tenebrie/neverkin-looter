import * as THREE from 'three/webgpu';
import { float, mix, mx_noise_float, normalView, positionGeometry, uniform, vec3 } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import { tint } from '../instances.ts';
import type { BuiltModel } from '../modelParts.ts';

const HEIGHT = 2.1;

/** Steam or smoke that rises from the origin, widens, and comes apart in wisps. */
export function createSteam(color = 0xd2cec6): NonNullable<BuiltModel['moving']> {
    const time = uniform(0);
    const object = new THREE.Group();
    // Two veils, one inside the other, that drift at different speeds.
    for (const [bottom, top, speed, seed, strength] of [
        [0.17, 0.36, 0.55, 0, 0.55],
        [0.08, 0.2, 0.8, 7, 0.7],
    ] as const) {
        const material = new THREE.MeshBasicNodeMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        const up = positionGeometry.y.div(HEIGHT).add(0.5);
        const rise = time.mul(speed);
        const swing = (offset: number) =>
            mx_noise_float(vec3(offset + seed, up.mul(1.6).sub(rise.mul(0.9)), time.mul(0.15)))
                .mul(up)
                .mul(0.42);
        // Leaning a little downwind.
        const lean = up.mul(up).mul(0.18);
        material.positionNode = positionGeometry.add(vec3(swing(0).add(lean), 0, swing(3)));
        const wisps = mx_noise_float(
            positionGeometry.mul(vec3(3.4, 2.1, 3.4)).sub(vec3(seed, rise.mul(2.1), 0)),
        );
        const thin = up.mul(0.5);
        const shape = ramp(thin.sub(0.3), thin.add(0.32), wisps.add(0.3));
        const ends = ramp(0, 0.12, up).mul(ramp(1, 0.35, up));
        // Seen from the side, a veil would show its edge.
        const facing = ramp(0.08, 0.85, normalView.z.abs());
        material.colorNode = mix(tint(color), tint(color).mul(0.5), up);
        material.opacityNode = shape.mul(ends).mul(facing).mul(float(strength));
        const veil = new THREE.Mesh(
            new THREE.CylinderGeometry(top, bottom, HEIGHT, 14, 10, true),
            material,
        );
        veil.position.y = HEIGHT / 2;
        veil.renderOrder = 3;
        object.add(veil);
    }
    return { object, update: (clock) => (time.value = clock) };
}
