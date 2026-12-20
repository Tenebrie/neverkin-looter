import * as THREE from 'three/webgpu';
import {
    cameraProjectionMatrix,
    cameraViewMatrix,
    positionGeometry,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import type { Effect } from '../effects.ts';
import { createLayer, four, rgb } from '../instances.ts';
import { ramp } from '../colorRamp.ts';
import type { Stage } from '../stage.ts';
import { between, TAU } from '../stage.ts';

const COUNT = 14;

/** Hearts that float up and sway. */
export function createHearts(stage: Stage): Effect {
    const hearts = stage.layer(createHeartLayer(stage.scene));

    return (effect) => {
        const { position, radius, palette } = effect;
        stage.flash(effect, 40, 0.8, 9);
        const all = Array.from({ length: COUNT }, (_, i) => ({
            angle: (i / COUNT) * TAU + between(-0.2, 0.2),
            out: radius * between(0.5, 1.15),
            size: between(0.16, 0.36),
            rise: between(2, 4.2),
            delay: between(0, 0.35),
            color: rgb(Math.random() < 0.3 ? palette.hot : palette.main, between(1, 1.7)),
        }));
        return ({ progress }) => {
            for (const { angle, out, size, rise, delay, color } of all) {
                const t = (progress - delay) / (1 - delay);
                if (t <= 0) continue;
                const sway = Math.sin(t * 7 + angle * 3) * 0.2;
                const grown = Math.min(1, t * 6) * (1 - t ** 4);
                hearts.add(
                    [
                        position.x + Math.cos(angle) * out + sway,
                        1.2 + rise * t,
                        position.y + Math.sin(angle) * out,
                        size * grown,
                    ],
                    color,
                );
            }
        };
    };
}

/** They face the camera. `place` is the centre and size. */
function createHeartLayer(scene: THREE.Scene) {
    const place = four('place');
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const center = cameraViewMatrix.mul(vec4(place.xyz, 1)).xyz;
    const corner = vec3(positionGeometry.xy.mul(2).mul(place.w), 0);
    material.vertexNode = cameraProjectionMatrix.mul(vec4(center.add(corner), 1));
    const point = uv().mul(2.6).sub(1.3);
    const y = point.y.add(0.1);
    const round = point.x.mul(point.x).add(y.mul(y)).sub(1);
    const heart = round.mul(round).mul(round).sub(point.x.mul(point.x).mul(y).mul(y).mul(y));
    material.colorNode = four('tint').xyz.mul(point.y.mul(0.25).add(1));
    material.opacityNode = ramp(0.06, -0.06, heart);
    const quad = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, quad, material, ['place', 'tint'], 128);
    layer.mesh.renderOrder = 8;
    return layer;
}
