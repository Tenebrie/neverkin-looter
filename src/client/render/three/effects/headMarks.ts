import * as THREE from 'three/webgpu';
import {
    abs,
    atan,
    cameraProjectionMatrix,
    cameraViewMatrix,
    cos,
    float,
    fract,
    mix,
    positionGeometry,
    sin,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import type { Effect } from '../effects.ts';
import type { Four } from '../instances.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { followPresence } from '../markPresence.ts';
import type { Stage } from '../stage.ts';
import { TAU } from '../stage.ts';

// What turns over the head of whoever can do nothing. Each is one square that lies nearly flat, so that the head hides
// the far side of it.

/** How far they lean towards the camera, in radians. */
const LEAN = 0.5;
/** How many stars circle. */
const STARS = 3;

/** `turns` is how often it goes around in a second. */
const createHeadMark =
    (
        stage: Stage,
        layer: { add(...values: Four[]): void },
        look: { size: number; up: number; turns: number },
    ): Effect =>
    ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const follow = followPresence(stage, 0.3);
        return (effect, seconds) => {
            const { position, radius, height = 1 } = effect;
            const { shown } = follow(effect, seconds);
            const size = (0.3 + radius * 0.75) * look.size;
            layer.add(
                [
                    position.x,
                    height + look.up + size * 0.12,
                    position.y,
                    size * (0.8 + 0.2 * shown),
                ],
                [((stage.clock * look.turns) % 1) * TAU + seed, shown, 0, 0],
                ...[hot, main],
            );
        };
    };

/** Stars that circle the head, each with a tail of its own light. */
export const createStars = (stage: Stage): Effect =>
    createHeadMark(stage, stage.layer(createStarCircles(stage.scene)), {
        // Backwards, as the stars are at the front of their tails that way.
        ...{ size: 1, up: 0.1, turns: -0.42 },
    });

/** A soft spiral that winds inwards over the head of whoever is dazed. */
export const createSpiral = (stage: Stage): Effect =>
    createHeadMark(stage, stage.layer(createSpirals(stage.scene)), {
        ...{ size: 1, up: 0.28, turns: -0.55 },
    });

/** `paint` gets the place on it, from -1 to 1, and how far around it that is, from 0 to 1. */
function createFlatLayer(
    scene: THREE.Scene,
    paint: (at: {
        far: THREE.Node<'float'>;
        around: THREE.Node<'float'>;
        hot: THREE.Node<'vec3'>;
        main: THREE.Node<'vec3'>;
    }) => { color: THREE.Node<'vec3'>; opacity: THREE.Node<'float'> },
) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    const { x, y } = positionGeometry.xy.mul(2).mul(place.w);
    const lying = vec3(x, y.mul(Math.sin(LEAN)), y.mul(-Math.cos(LEAN)));
    material.vertexNode = cameraProjectionMatrix.mul(
        cameraViewMatrix.mul(vec4(place.xyz.add(lying), 1)),
    );
    const point = uv().mul(2).sub(1);
    const turned = vec3(
        point.x.mul(cos(state.x)).sub(point.y.mul(sin(state.x))),
        point.x.mul(sin(state.x)).add(point.y.mul(cos(state.x))),
        0,
    );
    const { color, opacity } = paint({
        far: point.length(),
        around: atan(turned.y, turned.x).div(TAU).add(0.5),
        hot: four('hot').xyz,
        main: four('main').xyz,
    });
    material.colorNode = color.mul(state.y);
    material.opacityNode = opacity.mul(state.y).clamp(0, 1);
    const square = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, square, material, ['place', 'state', 'hot', 'main'], 128);
    layer.mesh.renderOrder = 6;
    return layer;
}

const createStarCircles = (scene: THREE.Scene) =>
    createFlatLayer(scene, ({ far, around, hot, main }) => {
        const ring = 0.7;
        const own = fract(around.mul(STARS));
        const out = far.sub(ring);
        // Metres are of no use here: all of it is in parts of its size. The star itself is at the end of its part.
        const ahead = own
            .sub(0.86)
            .mul(TAU / STARS)
            .mul(ring);
        const behind = ramp(0.86, 0.8, own).mul(own.div(0.86).max(0).pow(2.4));
        const thin = out.div(behind.mul(0.035).add(0.012));
        const tail = thin.mul(thin).negate().exp().mul(behind);
        const haze = out.mul(out).mul(-130).exp().mul(behind);
        const away = ahead.mul(ahead).add(out.mul(out)).sqrt();
        const rays = float(0.0022)
            .div(abs(ahead.mul(out)).add(0.0022))
            .mul(ramp(0.26, 0.02, away).max(0).pow(2));
        const heart = away.mul(away).mul(-420).exp();
        const star = rays.mul(0.9).add(heart.mul(1.4));
        const color = mix(main.mul(1.2), hot.mul(1.6), behind.mul(behind).mul(tail))
            .mul(tail.mul(0.95))
            .add(main.mul(haze.mul(0.3)))
            .add(mix(main, hot, 0.7).mul(star));
        const edge = ramp(1, 0.9, far);
        return { color: color.mul(edge), opacity: tail.mul(0.3).add(star.mul(0.3)).mul(edge) };
    });

const createSpirals = (scene: THREE.Scene) =>
    createFlatLayer(scene, ({ far, around, hot, main }) => {
        // Two arms, which are closer together further in.
        const wound = fract(around.add(far.max(0.001).pow(0.62).mul(1.55)).mul(2));
        const away = abs(wound.sub(0.5)).mul(2);
        const line = away.mul(away).mul(-9).exp();
        const core = away.mul(away).mul(-42).exp();
        const left = ramp(1, 0.35, far).mul(ramp(0.04, 0.3, far));
        const color = main
            .mul(line.mul(0.62))
            .add(hot.mul(core.mul(0.6)))
            .mul(left);
        return { color, opacity: line.mul(0.28).mul(left) };
    });
