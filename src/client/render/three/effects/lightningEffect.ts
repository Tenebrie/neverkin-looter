import * as THREE from 'three/webgpu';
import { abs, mix, mx_noise_float, uv, vec3 } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import type { Effect } from '../effects.ts';
import { createGlowingMaterial, createLayer, four, rgb } from '../instances.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/** A bolt from the sky that hits the ground, and flickers once more before it is gone. */
export function createLightning(stage: Stage): Effect {
    const bolts = stage.layer(createBolts(stage.scene));

    return (effect, { seed, share }) => {
        const { position, radius, palette } = effect;
        const { x, y } = position;
        stage.burst('sparks', Math.ceil(46 * share), effect, {
            speed: [3, 12],
            up: [2, 9],
            color: () => rgb(Math.random() < 0.5 ? palette.hot : palette.main, between(2, 5)),
            life: [0.2, 0.6],
            size: [0.035, 0.08],
            drag: 2.5,
            gravity: 18,
            stretch: 0.05,
        });
        stage.flash(effect, 110 * share, 0.3, 11);
        stage.shake(effect, 0.1 * share);
        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        return ({ progress }) => {
            const flicker = progress < 0.35 ? 1 : progress < 0.5 ? 0.15 : 0.7;
            const bright = flicker * (1 - progress) ** 1.5;
            const shape = seed + (progress < 0.5 ? 0 : 5);
            bolts.add([x, y, shape, bright], hot, main);
            stage.rings.add([x, y, radius * 1.1, 0], [progress, seed, 1.5 * share, 0], hot, main);
            stage.glows.add([x, 0.4, y, radius * 1.1], rgb(palette.main, bright * 1.6, 1));
        };
    };
}

/** `place` is the spot on the ground, a seed and the brightness. */
function createBolts(scene: THREE.Scene) {
    const place = four('place');
    const material = createGlowingMaterial();
    material.vertexNode = createRibbon(
        (part) => {
            const stray = (offset: number) =>
                mx_noise_float(vec3(part.mul(7), place.z, offset))
                    .mul(1.3)
                    .add(mx_noise_float(vec3(part.mul(24), place.z, offset + 3)).mul(0.35))
                    // It hits exactly where it was announced.
                    .mul(ramp(1, 0.8, part));
            return vec3(place.x.add(stray(0)), part.oneMinus().mul(11), place.y.add(stray(9)));
        },
        () => ramp(0, 0.1, place.w).mul(0.26),
    );
    const v = abs(uv().y.mul(2).sub(1));
    const core = ramp(0.35, 0, v);
    material.colorNode = mix(four('main').xyz, four('hot').xyz, core).mul(2.2);
    material.opacityNode = ramp(1, 0, v).pow(2).mul(0.6).add(core).mul(place.w);
    const strip = new THREE.PlaneGeometry(1, 1, 40, 1);
    const layer = createLayer(scene, strip, material, ['place', 'hot', 'main'], 32);
    layer.mesh.renderOrder = 6;
    return layer;
}
