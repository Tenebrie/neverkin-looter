import * as THREE from 'three/webgpu';
import {
    abs,
    Discard,
    Fn,
    mix,
    mx_fractal_noise_float,
    mx_noise_float,
    normalView,
    positionGeometry,
    varying,
    vec3,
} from 'three/tsl';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Four } from '../instances.ts';
import { createLayer, four, rgb } from '../instances.ts';
import { ramp } from '../colorRamp.ts';
import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import { getAreaWeight } from '../strikeWeights.ts';

interface Style {
    /** How far spikes stick out of the ball. 0 makes it look like fire. */
    spikes: number;
    /** How sparks fall, and how far they stray. */
    gravity: number;
    swirl: number;
    /** Defaults to the darkest colour of the theme. */
    smoke?: number;
    /** How much of everything there is. 1 if left out. */
    amount?: number;
}

export const fire: Style = { spikes: 0, gravity: 20, swirl: 0, smoke: 0x9a8884 };
export const crystal: Style = { spikes: 0.75, gravity: 6, swirl: 1.6 };
export const burst: Style = { ...fire, amount: 0.4 };
export const curse: Style = { spikes: 0.2, gravity: -2, swirl: 2, amount: 0.4 };
export const moonburst: Style = { ...crystal, spikes: 0.5, amount: 0.4 };

/** A ball that bursts, with a shockwave, sparks, smoke and pieces of what it is made of. Scales with its radius. */
export function createExplosion(stage: Stage, looks: Looks, style: Style): Effect {
    const { spikes, gravity, swirl, smoke, amount = 1 } = style;
    const balls = stage.layer(createFireballs(stage.scene));

    return (effect, { seed, share, scale }) => {
        const { theme, radius, position } = effect;
        const { x, y } = position;
        const power = radius / 2;
        const many = (count: number) => Math.ceil(count * share * amount);
        const { fleck, blast } = getLook(looks, effect.look);
        const isBall = typeof blast !== 'function';
        if (isBall) {
            stage.burst('sparks', many(190 * power), effect, {
                speed: [4 * power, 17 * power],
                up: [2, 12 * power],
                color: () => rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(2.5, 6)),
                life: [0.35, 1.1],
                size: [0.045, 0.11],
                drag: 2.2,
                gravity,
                stretch: 0.035,
                swirl,
            });
            // Embers that hang in the air.
            stage.burst('sparks', many(80 * power), effect, {
                speed: [0.5, 4 * power],
                up: [0.5, 4],
                color: () => rgb(theme.main, between(1.2, 3.5)),
                life: [0.9, 2.4],
                size: [0.03, 0.07],
                from: radius * 0.6,
                drag: 1.8,
                gravity: -0.8,
                swirl: 0.7,
            });
            stage.burst('smoke', many(20 * power), effect, {
                speed: [0.8, 3.2 * power],
                up: [0.6, 2.4],
                color: () =>
                    Math.random() < 0.45
                        ? rgb(theme.main, between(0.08, 0.3))
                        : rgb(smoke ?? theme.deep, between(0.2, 0.6)),
                life: [0.8, 1.9],
                size: [0.5 * power * scale, 1.1 * power * scale],
                from: radius * 0.4,
                height: 0.6,
                drag: 2.5,
                gravity: -0.5,
            });
        }
        // What it is made of, thrown about.
        stage.burst((one) => fleck(theme, one), many(12 * power), effect, {
            speed: [3, 9 * power],
            up: [4, 10 * power],
            color: () => rgb(theme.main),
            life: [0.9, 1.7],
            size: [0.06, 0.17],
            drag: 0.6,
            gravity: 24,
        });
        stage.flash(effect, 150 * power * Math.max(share, 0.3) * amount, 0.5, 9 + radius * 3);
        stage.shake(effect, 0.28 * power * share * amount);
        if (amount === 1) stage.wave(effect, radius * 1.7);

        const ground = touchGround(stage, looks, effect);
        const weight = getAreaWeight(radius) * scale;
        ground.leave('burst', { x, y, radius, angle: effect.facing, weight, seed });
        const drawFlare = ground.flare(x, y, radius * 1.9, weight);

        const [hot, main, deep] = [rgb(theme.hot), rgb(theme.main), rgb(theme.deep)];
        const ball: Four = [x, radius * 0.35, y, radius * 0.8 * scale];
        const start = { seed, share: share * amount };
        const drawOwn = isBall ? undefined : blast(effect, start);
        const drawAround = typeof blast === 'object' ? blast.around(effect, start) : undefined;
        return (now, seconds) => {
            const { progress } = now;
            drawFlare(seconds);
            drawAround?.(now, seconds);
            if (drawOwn) drawOwn(now, seconds);
            else balls.add(ball, [progress, seed, spikes, 2.4], hot, main, deep);
            const ring: Four = [
                Math.min(1, progress * 1.5),
                seed,
                (drawOwn ? 0.8 : 1.8) * share,
                0,
            ];
            stage.rings.add([x, y, radius * 1.5 * scale, 0], ring, hot, main);
            const blink = Math.max(0, 1 - progress * 5);
            // The ball burns out of a glare. Anything else would only be hidden by one.
            const glare = drawOwn ? 0.7 : 2.2;
            const glow = rgb(theme.hot, glare * share * blink ** 2, drawOwn ? 0 : 1.5);
            if (blink > 0) stage.glows.add([x, 1, y, radius * 1.7 * scale], glow);
        };
    };
}

/**
 * Balls of fire that burn away from the outside. `place` is the centre and radius. `state` is
 * progress, seed, spikiness and brightness.
 */
function createFireballs(scene: THREE.Scene) {
    const place = four('place');
    const state = four('state');
    const material = new THREE.MeshBasicNodeMaterial();

    const direction = positionGeometry.normalize();
    const seeded = direction.mul(1.5).add(vec3(state.y, state.x.mul(-1.6), state.y.mul(1.7)));
    const lumps = mx_fractal_noise_float(seeded, 3);
    const spikes = abs(mx_noise_float(direction.mul(3.2).add(state.y)))
        .oneMinus()
        .max(0)
        .pow(5);
    const swell = state.x.oneMinus().max(0).pow(4).oneMinus();
    const radius = place.w.mul(swell).mul(lumps.mul(0.55).add(0.85).add(spikes.mul(state.z)));
    const rise = state.x.mul(state.x).mul(place.w).mul(0.5);
    material.positionNode = place.xyz
        .add(direction.mul(radius).mul(vec3(1, 0.85, 1)))
        .add(vec3(0, rise, 0));

    const way = varying(direction);
    material.colorNode = Fn(() => {
        const flow = vec3(state.y.mul(3), state.x.mul(-2.5), state.y);
        const fine = mx_fractal_noise_float(way.mul(3.4).add(flow), 4);
        Discard(fine.mul(0.5).add(0.5).lessThan(state.x.mul(1.5).sub(0.38)));
        const facing = normalView.z.abs();
        const heat = state.x.oneMinus().mul(1.25).add(fine.mul(0.7)).add(facing.mul(0.35)).sub(0.6);
        const deep = four('deep').xyz.mul(0.12);
        const warm = mix(deep, four('main').xyz, ramp(0.05, 0.4, heat));
        const hottest = mix(warm, four('hot').xyz, ramp(0.5, 1.15, heat));
        return hottest.mul(heat.clamp(0, 1.2).max(0).pow(2).mul(state.w).add(0.5));
    })();

    // Triangles share their corners, so that the noise is worked out once for each instead of six times.
    const ball = new THREE.IcosahedronGeometry(1, 7);
    ball.deleteAttribute('uv');
    const shape = mergeVertices(ball);
    return createLayer(scene, shape, material, ['place', 'state', 'hot', 'main', 'deep'], 128);
}
