import * as THREE from 'three/webgpu';
import { abs, mix, mx_noise_float, positionGeometry, uv, vec3 } from 'three/tsl';
import type { Effect } from '../effects.ts';
import { createLayer, four, createGlowingMaterial, rgb } from '../instances.ts';
import { ramp } from '../colorRamp.ts';
import type { Stage } from '../stage.ts';
import { between, TAU } from '../stage.ts';

const HEIGHT = 6;

/** A column of light that narrows to a thread, with sparks carried upwards. */
export function createWarp(stage: Stage): Effect {
    const columns = stage.layer(createColumns(stage.scene));

    return (effect, { seed, share }) => {
        const { position, radius, palette } = effect;
        const { x, y } = position;
        for (let i = 0; i < 70; i++) {
            const angle = Math.random() * TAU;
            const out = radius * between(0.3, 1.1);
            stage.particles.emit('sparks', {
                position: [x + Math.cos(angle) * out, between(0, 1), y + Math.sin(angle) * out],
                velocity: [-Math.sin(angle) * 2, between(3, 11), Math.cos(angle) * 2],
                life: between(0.4, 1),
                size: between(0.03, 0.07),
                color: rgb(Math.random() < 0.4 ? palette.hot : palette.main, between(1.6, 4)),
                drag: 1.6,
                stretch: 0.05,
                swirl: 0.8,
                delay: between(0, 0.2),
            });
        }
        stage.flash(effect, 110 * share, 0.6, 12);
        stage.wave(effect, 2.5);

        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        return ({ progress }) => {
            const width = radius * (1 - progress) ** 1.5;
            columns.add([x, y, width, seed], [progress, 1.6 * share, 0, 0], hot, main);
            stage.rings.add([x, y, radius * 3, 0], [progress, seed, 1.2 * share, 0], hot, main);
        };
    };
}

/** `place` is x, z, radius and a seed. `state` is progress and brightness. */
function createColumns(scene: THREE.Scene) {
    const place = four('place');
    const state = four('state');
    const material = createGlowingMaterial();
    const up = uv().y;
    material.positionNode = vec3(
        place.x.add(positionGeometry.x.mul(place.z)),
        positionGeometry.y.add(0.5).mul(HEIGHT),
        place.y.add(positionGeometry.z.mul(place.z)),
    );
    const streaks = mx_noise_float(vec3(uv().x.mul(18), up.mul(2).sub(state.x.mul(5)), place.w));
    material.colorNode = mix(four('main').xyz, four('hot').xyz, ramp(0.6, 0, up));
    material.opacityNode = abs(streaks)
        .mul(1.4)
        .add(0.35)
        .mul(ramp(1, 0.1, up))
        .mul(state.x.oneMinus())
        .mul(state.y);
    const shape = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
    const layer = createLayer(scene, shape, material, ['place', 'state', 'hot', 'main'], 16);
    layer.mesh.renderOrder = 5;
    return layer;
}
