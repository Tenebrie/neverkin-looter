import * as THREE from 'three/webgpu';
import {
    abs,
    atan,
    cameraPosition,
    cameraProjectionMatrix,
    cameraViewMatrix,
    cos,
    dot,
    mix,
    mx_noise_float,
    normalize,
    positionGeometry,
    positionWorld,
    reflect,
    sin,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createShafts } from '../flyingSpears.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, createStream } from '../stage.ts';
import type { Look } from './elementLook.ts';
import { getPointAlong, getPower } from './elementLook.ts';

/** Bleeds, as finely as wine: dark and glossy with a thin bright rim, silk that trails behind, and a few drops. */
export function createPhysicalLook(stage: Stage): Look {
    const needles = stage.layer(createNeedles(stage.scene));
    const silk = stage.layer(createWineSilk(stage.scene));
    const cuts = stage.layer(createCrescents(stage.scene));
    const blades = stage.layer(createSatinBlades(stage.scene));

    return {
        tone: (theme) => ({ hot: rgb(theme.hot, 0.32), main: rgb(theme.main, 0.4), bright: 1 }),

        body({ theme }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ at, yaw, pitch, length, thick }) =>
                needles.add([...at, length * 1.2], [yaw, pitch, thick * 0.75, 1], hot, main);
        },

        /** A thin band of silk, wound around it. */
        coating({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, thick } = flying;
                const wide = 0.032 * Math.min(1, thick / 0.09) * getPower(flying);
                silk.add(
                    [...getPointAlong(flying, length * 0.3), seed],
                    [...getPointAlong(flying, -length * 0.55), wide],
                    [flying.flown, 1.1, 0, thick * 0.5 + 0.045],
                    ...[hot, main],
                );
            };
        },

        trail({ theme, seed, share }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const drops = createStream(16 * share);
            return (flying, seconds) => {
                const { length, flown, thick, yaw } = flying;
                const long = Math.min(flown, 2.1 + 0.5 * getPower(flying));
                silk.add(
                    [...getPointAlong(flying, -length * 0.3), seed],
                    [
                        ...getPointAlong(flying, -length * 0.3 - long),
                        0.085 * Math.min(1, thick / 0.09),
                    ],
                    [flown, 1, 0.13, 0],
                    ...[hot, main],
                );
                for (let i = drops(seconds); i > 0; i--)
                    stage.particles.emit('drops', {
                        position: getPointAlong(flying, -between(0.2, 1)),
                        velocity: [Math.cos(yaw) * 2.5, between(-0.2, 0.6), Math.sin(yaw) * 2.5],
                        life: between(0.35, 0.55),
                        size: between(0.022, 0.036),
                        color: rgb(theme.main, 0.55),
                        drag: 1.5,
                        gravity: 11,
                        stretch: 0.025,
                    });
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
            if (Math.random() < 0.72) return;
            stage.particles.emit('drops', {
                ...{ position, delay },
                velocity: [velocity[0] * 0.6, velocity[1] * 0.6 + 0.5, velocity[2] * 0.6],
                life: between(0.35, 0.6),
                size: between(0.022, 0.04),
                color: rgb(theme.main, 0.55),
                drag: 2,
                gravity: 12,
                stretch: 0.025,
            });
        },

        /** One short cut, and a few drops. */
        hit(effect, { share, seed, isBlow }) {
            const { theme } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const tilt = -0.65 + Math.sin(seed * 5) * 0.45 + (Math.floor(seed * 7) % 2) * Math.PI;
            const size = isBlow ? 0.56 : 0.46;
            stage.burst('drops', Math.ceil(5 * share), effect, {
                speed: [1.5, 4.5],
                up: [1, 3.2],
                color: () => rgb(theme.main, 0.55),
                life: [0.35, 0.6],
                size: [0.025, 0.045],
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

/** Slim needles of something dark that shines. See `createShafts`. */
const createNeedles = (scene: THREE.Scene) =>
    createShafts(
        scene,
        [
            [0, -0.5],
            [0.35, -0.36],
            [0.8, -0.12],
            [1, 0.04],
            [0.55, 0.24],
            [0, 0.5],
        ],
        {
            sides: 10,
            capacity: 128,
            paint({ normal }) {
                const toEye = normalize(cameraPosition.sub(positionWorld));
                const facing = abs(dot(normal, toEye));
                const rim = ramp(0.5, 0.12, facing);
                const mirrored = reflect(toEye.negate(), normal);
                const glint = ramp(0.86, 0.97, dot(mirrored, vec3(-0.3, 0.9, 0.3).normalize()));
                const [hot, main] = [four('hot').xyz, four('main').xyz];
                return main
                    .mul(facing.mul(0.16).add(0.06))
                    .add(main.mul(rim).mul(1.1))
                    .add(hot.mul(rim.mul(rim).mul(0.55).add(glint.mul(1.1))));
            },
        },
    );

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
        .add(mix(main, hot, 0.5).mul(hem.mul(0.5).add(sheen.mul(0.12))));
    const shown = cut.mul(state.y.clamp(0, 1));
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
    const centre = cameraViewMatrix.mul(vec4(place.xyz, 1)).xyz;
    const corner = positionGeometry.xy.mul(2).mul(place.w);
    const [turnX, turnY] = [cos(state.x), sin(state.x)];
    const turned = vec2(
        corner.x.mul(turnX).sub(corner.y.mul(turnY)),
        corner.x.mul(turnY).add(corner.y.mul(turnX)),
    );
    // In front of whoever it is on, so that their body doesn't hide it.
    material.vertexNode = cameraProjectionMatrix.mul(vec4(centre.add(vec3(turned, 0.9)), 1));
    const point = uv().mul(2).sub(1);
    const outer = point.length();
    const inner = point.add(vec2(state.y.mul(0.12).add(0.2), 0)).length();
    const progress = state.y;
    // Drawn from one end to the other, and then it closes from where it began.
    const along = atan(point.y, point.x).div(1.9).mul(0.5).add(0.5);
    const drawn = ramp(0, 0.12, progress.mul(4.2).sub(along)).mul(
        ramp(-0.05, 0.25, along.sub(progress.mul(1.7).sub(0.7))),
    );
    const moon = ramp(0.96, 0.93, outer)
        .mul(ramp(0.87, 0.91, inner))
        .mul(ramp(-0.1, 0.1, point.x));
    const rim = ramp(0.89, 0.93, outer);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const shown = moon.mul(drawn).mul(state.z);
    material.colorNode = mix(main.mul(0.5), mix(main, hot, 0.7), rim).mul(shown);
    material.opacityNode = shown.mul(0.92);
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
            const cloth = ramp(0, 0.12, left.sub(depth));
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
