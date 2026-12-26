import * as THREE from 'three/webgpu';
import { abs, float, mx_noise_float, uv, vec3 } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import type { Effect } from '../effects.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { paintBolt } from '../looks/boltPath.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/** How high it comes from, and half the width of the band that it is drawn on, in metres. */
const [SKY, HALF] = [12, 1.5];
/** When it strikes, in seconds: once, and again along another way while the first one cools. */
const STRIKES = [
    { at: 0, bright: 1 },
    { at: 0.09, bright: 0.75 },
] as const;
/** Seconds until the last of a bolt has cooled. */
const COOLING = 0.62;

/** A bolt from the sky that is there at once, hits the ground, and cools where it was. */
export function createLightning(stage: Stage, looks: Looks): Effect {
    const bolts = stage.layer(createBolts(stage.scene));

    return (effect, { seed, share }) => {
        const { position, radius, theme } = effect;
        const { x, y } = position;
        const look = getLook(looks, effect.look ?? 'static');
        stage.burst((one) => look.spark(theme, one), Math.ceil(40 * share), effect, {
            speed: [3, 12],
            up: [2, 9],
            color: () => rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(2, 5)),
            life: [0.2, 0.6],
            size: [0.03, 0.07],
            drag: 2.5,
            gravity: 18,
            stretch: 0.05,
        });
        // Runs off along the ground.
        stage.burst((one) => look.fleck(theme, one), Math.ceil(12 * share), effect, {
            speed: [2, 6],
            up: [0, 1.5],
            color: () => rgb(theme.main),
            life: [0.6, 1.2],
            size: [0.08, 0.16],
            height: 0.3,
        });
        stage.flash(effect, 110 * share, 0.3, 11);
        stage.shake(effect, 0.1 * share);
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const lean = [between(-1.6, 1.6), between(-1.6, 1.6)] as const;
        let age = 0;
        return ({ progress }, seconds) => {
            age += seconds;
            for (const [index, { at, bright }] of STRIKES.entries()) {
                const own = age - at;
                if (own < 0 || own > COOLING) continue;
                bolts.add([x, y, ...lean], [seed + index * 7.7, own, bright, 0], hot, main);
            }
            const left = (1 - progress) ** 3;
            stage.rings.add([x, y, radius * 1.1, 0], [progress, seed, 0.4 * share, 0], hot, main);
            stage.glows.add([x, 0.4, y, radius * 1.1], rgb(theme.main, left * 1.4 * share, 1));
        };
    };
}

/** `place` is the spot on the ground, and how far it comes from the side. `state` is a seed, its age and brightness. */
function createBolts(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    const way = vec3(place.z, SKY, place.w);
    material.vertexNode = createRibbon(
        (part) => vec3(place.x, 0, place.y).add(way.mul(part)),
        () => float(HALF),
        () => way,
    );
    const up = uv().x.mul(SKY);
    const side = uv().y.mul(2).sub(1);
    // It hits exactly where it was announced, however far it strays on its way there.
    const narrow = ramp(0, 2.2, up).mul(0.96).add(0.04);
    const patch = mx_noise_float(vec3(up.mul(0.5), state.x, 41))
        .mul(0.25)
        .add(0.85);
    const { color, opacity } = paintBolt(
        {
            place: up,
            across: side.mul(HALF).div(narrow),
            age: state.y,
            aged: state.y.div(patch.mul(COOLING)).clamp(0, 1),
            seed: state.x,
            charged: float(0),
        },
        { large: 3, bold: 2.2 },
    );
    const shown = state.z.mul(ramp(1, 0.6, abs(side))).mul(ramp(1, 0.75, uv().x));
    material.colorNode = color.mul(shown);
    material.opacityNode = opacity.mul(shown).clamp(0, 1);
    const strip = new THREE.PlaneGeometry(1, 1, 1, 1);
    const layer = createLayer(scene, strip, material, ['place', 'state', 'hot', 'main'], 64);
    layer.mesh.renderOrder = 6;
    return layer;
}
