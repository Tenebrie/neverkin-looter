import * as THREE from 'three/webgpu';
import { abs, atan, cos, mix, mx_noise_float, sin, uv, vec2, vec3 } from 'three/tsl';
import { createBillboard } from '../billboard.ts';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, createStream } from '../stage.ts';
import type { Look } from './elementLook.ts';
import { createLightBody, getPointAlong, getPower, getTrail } from './elementLook.ts';

/** Bleeds, as finely as wine: dark and glossy with a thin bright rim, silk that trails behind, and a few drops. */
export function createPhysicalLook(stage: Stage): Look {
    const silk = stage.layer(createWineSilk(stage.scene));
    const cuts = stage.layer(createCrescents(stage.scene));
    const blades = stage.layer(createSatinBlades(stage.scene));

    /** Fine drops, more light than matter, which fall. */
    const drip = (
        theme: Parameters<Look['spark']>[0],
        position: readonly [number, number, number],
        velocity: readonly [number, number, number],
        delay = 0,
    ) =>
        stage.particles.emit('sparks', {
            ...{ position, velocity, delay },
            life: between(0.35, 0.65),
            size: between(0.013, 0.026),
            color: rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(1.4, 2.6)),
            drag: 1.5,
            gravity: 9,
            stretch: 0.045,
        });

    return {
        body: createLightBody(stage, { bright: 1.35, wide: 0.7, sharp: 0.6 }),
        bright: 1.6,

        /** A thread of silk, wound around it. */
        coating({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, thick, flown, shown } = flying;
                silk.add(
                    [...getPointAlong(flying, length * 0.25), seed],
                    [...getPointAlong(flying, -length * 0.7), 0.026 * getPower(flying)],
                    [flown, shown, 0, thick * 0.4 + 0.04],
                    hot,
                    main,
                );
                const tip = getPointAlong(flying, length * 0.35);
                stage.glows.add([...tip, 0.34], rgb(theme.main, 0.55 * shown));
            };
        },

        trail({ theme, seed, share }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const drops = createStream(34 * share);
            return (flying, seconds) => {
                const { length, flown, yaw } = flying;
                const trail = getTrail(flying, 2.2 + 0.5 * getPower(flying), 0.7);
                if (!trail) return;
                const front = length * 0.2;
                silk.add(
                    [...getPointAlong(flying, front + trail.head), seed],
                    [...getPointAlong(flying, front + trail.tail), 0.1 * trail.left ** 0.7],
                    [flown + trail.head, trail.left ** 0.5, 0.13, 0],
                    hot,
                    main,
                );
                for (let i = drops(seconds); i > 0; i--)
                    drip(theme, getPointAlong(flying, -between(0.1, 1.2)), [
                        Math.cos(yaw) * 2.2,
                        between(-0.2, 0.6),
                        Math.sin(yaw) * 2.2,
                    ]);
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ x, y, height, facing, radius, arc, turn, progress }) =>
                blades.add(
                    [x, height, y, facing],
                    [radius, arc * 1.15, 0.5, 1],
                    [progress, seed, 1, turn],
                    ...[hot, main],
                );
        },

        /** Only a few, as drops that fall. */
        spark(theme, { position, velocity, delay = 0 }) {
            if (Math.random() < 0.5) return;
            drip(
                theme,
                position,
                [velocity[0] * 0.6, velocity[1] * 0.6 + 0.5, velocity[2] * 0.6],
                delay,
            );
        },

        /** One short cut, and a few drops. */
        hit(effect, { share, seed, isBlow }) {
            const { theme } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const tilt = -0.65 + Math.sin(seed * 5) * 0.45 + (Math.floor(seed * 7) % 2) * Math.PI;
            const size = isBlow ? 0.56 : 0.46;
            stage.burst('sparks', Math.ceil(9 * share), effect, {
                speed: [1.5, 4.5],
                up: [1, 3.2],
                color: () => rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(1.4, 2.6)),
                life: [0.35, 0.6],
                size: [0.014, 0.028],
                spread: 1.8,
                height: CHEST,
                drag: 1.5,
                gravity: 12,
                stretch: 0.025,
            });
            return ({ position: { x, y }, progress }) =>
                cuts.add(
                    [x, CHEST + 0.25, y, size],
                    [tilt, progress, 0.6 + 0.4 * share, 0],
                    ...[hot, main],
                );
        },
    };
}

/**
 * Silk between two points, which stays where it was drawn. `from` is where it begins and a seed. `to` is where it
 * ends and half its width. `state` is how far the beginning has come, the brightness, how far it waves, and how
 * far from the straight line it winds around that, if it does.
 */
function createWineSilk(scene: THREE.Scene) {
    const [from, to, state] = [four('from'), four('to'), four('state')];
    const material = createSheerMaterial();
    const span = to.xyz.sub(from.xyz);
    const long = span.length();
    const sideways = vec3(span.z.negate(), 0, span.x).div(span.xz.length().max(0.001));
    /** How far along the whole way a part of it is, in metres. */
    const placeAt = (part: THREE.Node<'float'>) => state.x.sub(part.mul(long));
    material.vertexNode = createRibbon(
        (part) => {
            const place = placeAt(part);
            // Calm where it is held.
            const wave = part.mul(state.z);
            const [turn, winding] = [place.mul(3.1).add(from.w), part.mul(9).add(from.w)];
            return from.xyz
                .add(span.mul(part))
                .add(sideways.mul(sin(turn).mul(wave).add(cos(winding).mul(state.w))))
                .add(vec3(0, cos(turn.mul(0.8)).mul(wave).add(sin(winding).mul(state.w)), 0));
        },
        // Thins out to nothing.
        (part) =>
            to.w
                .mul(ramp(0, 0.08, part))
                .mul(part.oneMinus().max(0).pow(0.8))
                .mul(cos(placeAt(part).mul(3.6).add(from.w)).abs().mul(0.6).add(0.4)),
    );
    const across = uv().y.mul(2).sub(1);
    // It turns around itself, so that light runs over it.
    const fold = sin(placeAt(uv().x).mul(3.6).add(from.w).add(across.mul(0.9)));
    const sheen = ramp(0.55, 1, fold);
    const hem = ramp(0.62, 0.9, across);
    const cut = ramp(1, 0.9, abs(across));
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const color = main
        .mul(sheen.mul(0.75).add(0.22))
        .add(mix(main, hot, 0.6).mul(hem.mul(0.95).add(sheen.mul(0.25))));
    // It comes out of the light at its front, and goes out before its end.
    const shown = cut
        .mul(state.y.clamp(0, 1))
        .mul(ramp(0, 0.45, uv().x))
        .mul(ramp(1, 0.55, uv().x));
    material.colorNode = color.mul(shown);
    material.opacityNode = shown.mul(0.85);
    const layer = createLayer(
        scene,
        new THREE.PlaneGeometry(1, 1, 30, 1),
        material,
        ['from', 'to', 'state', 'hot', 'main'],
        384,
    );
    layer.mesh.renderOrder = 4;
    return layer;
}

/**
 * Short cuts in the shape of a new moon, which face the camera. `place` is the middle and size. `state` is which
 * way it is turned, its progress and how strong it is.
 */
function createCrescents(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, state.x);
    const point = uv().mul(2).sub(1);
    const outer = point.length();
    const inner = point.add(vec2(state.y.mul(0.12).add(0.2), 0)).length();
    const progress = state.y;
    // Drawn from one end to the other, and then it closes from where it began.
    const along = atan(point.y, point.x).div(1.9).mul(0.5).add(0.5);
    const drawn = ramp(0, 0.12, progress.mul(4.2).sub(along)).mul(
        ramp(-0.05, 0.25, along.sub(progress.mul(1.7).sub(0.7))),
    );
    // A line of light, and behind it silk that is torn into threads and gone before it has an edge.
    const moon = ramp(0.96, 0.93, outer).mul(ramp(0.1, 0.8, point.x));
    // Thin at both ends, like a cut.
    const rim = ramp(0.9, 0.935, outer)
        .mul(moon)
        .mul(ramp(0.2, 0.95, point.x));
    const depth = ramp(0.86, 1.05, inner);
    const threads = mx_noise_float(vec3(along.mul(3), outer.mul(16), state.x))
        .mul(0.8)
        .add(0.55)
        .clamp(0, 1);
    const cloth = moon.mul(depth).mul(threads);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const shown = drawn.mul(state.z);
    material.colorNode = main
        .mul(cloth.mul(0.9))
        .add(mix(main, hot, 0.8).mul(rim.mul(1.7)))
        .mul(shown);
    material.opacityNode = cloth.mul(0.75).add(rim.mul(0.5)).clamp(0, 1).mul(shown);
    const layer = createLayer(
        scene,
        new THREE.PlaneGeometry(1, 1),
        material,
        ['place', 'state', 'hot', 'main'],
        128,
    );
    layer.mesh.renderOrder = 7;
    return layer;
}

/** Dark satin with a thin bright edge, which thins out behind the blade. */
const createSatinBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.34,
        material: createSheerMaterial(),
        paint({ u, v, behind, progress, seed }) {
            // Long, slow folds that run along with the swing.
            const folds = mx_noise_float(
                vec3(u.mul(2.2).sub(progress), v.mul(5).add(u.mul(3)), seed),
            );
            const sheen = ramp(0.1, 0.55, folds);
            const depth = v.oneMinus();
            // As deep as there is time since the blade passed, down to a thread.
            const left = ramp(1, 0.1, behind.mul(0.7).add(progress.mul(0.75)));
            // Torn into threads towards the inside, rather than cut.
            const cloth = ramp(0, 0.5, left.sub(depth).add(folds.mul(0.35)));
            const rim = ramp(0.9, 0.955, v).mul(ramp(1, 0.985, v));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const color = main
                .mul(sheen.mul(0.7).add(0.16))
                .add(mix(main, hot, 0.65).mul(rim.mul(1.1)));
            return {
                color,
                opacity: cloth
                    .mul(ramp(1, 0.985, v))
                    .mul(ramp(0, 0.02, behind))
                    .mul(ramp(1, 0.7, progress))
                    .mul(0.92),
            };
        },
    });
