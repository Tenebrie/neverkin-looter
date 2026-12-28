import * as THREE from 'three/webgpu';
import {
    abs,
    atan,
    cos,
    floor,
    fract,
    max,
    mix,
    mx_fractal_noise_float,
    mx_noise_float,
    sin,
    uv,
    vec2,
    vec3,
} from 'three/tsl';
import { createBillboard } from '../billboard.ts';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createSweptAir } from '../sweptAir.ts';
import { createSweptFloor } from '../sweptFloor.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import type { Stage } from '../stage.ts';
import { between, createStream } from '../stage.ts';
import type { Look } from './elementLook.ts';
import { createLightBody, getLaid, getPointAlong, getPower } from './elementLook.ts';

type Point = readonly [number, number, number];

/** Freezes the air: a thin, hard line of light, frost that creeps out from it, mist that sinks, and a few glints. */
export function createColdLook(stage: Stage): Look {
    const layFrostTrail = createFrostTrails(stage);
    const bursts = stage.layer(createFrostBursts(stage.scene));
    const blades = stage.layer(createFrostyBlades(stage.scene));

    const sinkMist = ([x, y, z]: Point, size: number, strength = 1) =>
        stage.particles.emit('smoke', {
            position: [x, y - 0.05, z],
            velocity: [between(-0.25, 0.25), between(-0.7, -0.35), between(-0.25, 0.25)],
            life: between(0.5, 0.9),
            size: size * between(0.8, 1.2),
            color: [0.13 * strength, 0.2 * strength, 0.26 * strength, 0],
            drag: 1.5,
        });
    /** Hangs in the air, and hardly moves. */
    const glint = ([x, y, z]: Point, theme: Parameters<Look['spark']>[0], away = 0.1) =>
        stage.particles.emit('sparks', {
            position: [
                x + between(-away, away),
                y + between(-away, away),
                z + between(-away, away),
            ],
            velocity: [between(-0.2, 0.2), between(-0.5, -0.1), between(-0.2, 0.2)],
            life: between(0.3, 0.75),
            size: between(0.012, 0.024),
            color: rgb(theme.hot, between(2, 5)),
            drag: 1,
        });

    const swept = {
        air: createSweptAir(stage, { fine: 11, torn: 0.4, sways: 0.12, much: 0.55, hot: 0.8 }),
        trace: layColdTrace(stage),
    };

    return {
        swept,
        ground: 'untouched',
        body: createLightBody(stage, { bright: 1.15, wide: 0.6 }),
        bright: 1.05,
        pull: 3.5,

        /** A breath of cold around the tip. */
        coating:
            ({ theme, size = 1 }) =>
            (flying) =>
                stage.glows.add(
                    [...getPointAlong(flying, flying.length * 0.3), 0.34 * size],
                    rgb(theme.main, 0.35 * getPower(flying) * flying.shown),
                ),

        trail({ theme, share, size = 1, ...way }) {
            const drawFrost = layFrostTrail({
                hot: rgb(theme.hot),
                main: rgb(theme.main),
                ...way,
                size,
            });
            const mist = createStream(14 * share * size);
            const glints = createStream(26 * share * size);
            return (flying, seconds) => {
                drawFrost(getLaid(flying, 0.3));
                for (let i = mist(seconds); i > 0; i--)
                    sinkMist(getPointAlong(flying, -between(0.3, 1.4) * size), 0.24 * size);
                for (let i = glints(seconds); i > 0; i--)
                    glint(getPointAlong(flying, -between(0.1, 1.2) * size), theme, 0.1 * size);
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ x, y, height, facing, radius, arc, turn, weapon, progress }) =>
                blades.add(
                    [x, height, y, facing],
                    [radius * 1.02, arc * 1.15, 0.5, 1],
                    [progress, seed, 1, turn],
                    [weapon.reach, weapon.height, 0, 0],
                    hot,
                    main,
                );
        },

        /** Glints that stay behind, rather than sparks. */
        spark(theme, { position, velocity, delay = 0 }) {
            if (Math.random() < 0.35) return;
            stage.particles.emit('sparks', {
                position,
                velocity: [velocity[0] * 0.35, velocity[1] * 0.2, velocity[2] * 0.35],
                life: between(0.3, 0.7),
                size: between(0.012, 0.026),
                color: rgb(Math.random() < 0.7 ? theme.hot : theme.main, between(2, 4.5)),
                drag: 5,
                gravity: 1,
                delay,
            });
        },

        blast: 'ball',

        /** Glittering frost, and a breath of mist now and then. */
        fleck(theme, { position, velocity, life, size, delay = 0 }) {
            const [x, y, z] = velocity;
            for (let i = 0; i < 3; i++)
                stage.particles.emit('sparks', {
                    ...{ position, delay },
                    velocity: [
                        x * 0.6 + between(-0.7, 0.7),
                        y * 0.5 + between(-0.5, 0.5),
                        z * 0.6 + between(-0.7, 0.7),
                    ],
                    life: life * between(0.5, 1),
                    size: size * between(0.14, 0.3),
                    color: rgb(Math.random() < 0.6 ? theme.hot : theme.main, between(2, 5)),
                    ...{ drag: 3, gravity: 1.8, swirl: 0.4 },
                });
            if (Math.random() < 0.35) sinkMist(position, size * 2.2, 0.8);
        },

        /** Frost that is there in an instant, and falls apart into dust that glitters. */
        hit(effect, { share, seed, isBlow, size: large }) {
            const { theme } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const size = (isBlow ? 0.95 : 0.8) * large;
            stage.burst('sparks', Math.ceil(20 * share), effect, {
                speed: [0.5, 4],
                up: [-0.3, 1.8],
                color: () => rgb(Math.random() < 0.7 ? theme.hot : theme.main, between(2, 5)),
                life: [0.3, 0.8],
                size: [0.012, 0.028],
                from: 0.2 * large,
                height: effect.level,
                drag: 5,
                gravity: 1.6,
            });
            const { x, y } = effect.position;
            for (let i = 0; i < 2; i++)
                sinkMist([x, effect.level + between(-0.1, 0.1), y], 0.42 * size, share);
            return ({ position, level, progress }) =>
                bursts.add(
                    [position.x, level, position.y, size],
                    [seed, progress, 0.6 + 0.4 * share, 0],
                    hot,
                    main,
                );
        },
    };
}

/** Something random between 0 and 1 for a place. */
const pick = (at: THREE.Node<'vec2'>) =>
    fract(sin(at.x.mul(127.1).add(at.y.mul(311.7))).mul(4375.85));

/**
 * How frost lies at a place, in metres. `needles` are fine lines that cross each other at the angle at which ice grows.
 * `grain` is how thick it is there, about -1 to 1. `glints` are a few points that catch the light.
 */
function layFrost(at: THREE.Node<'vec2'>, seed: THREE.Node<'float'>) {
    // Bent a little, as nothing grows quite straight.
    const bend = mx_noise_float(vec3(at.mul(3.1), seed)).mul(0.07);
    const needle = (angle: number, offset: number) => {
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const along = at.x.mul(c).add(at.y.mul(s)).add(bend);
        const across = at.y.mul(c).sub(at.x.mul(s)).add(bend);
        return ramp(
            0.17,
            0,
            abs(mx_noise_float(vec3(along.mul(3.5), across.mul(21), seed.add(offset)))),
        );
    };
    const grain = mx_fractal_noise_float(vec3(at.mul(7), seed.add(3)), 3);
    const cells = at.mul(17);
    const catching = ramp(0.93, 0.96, pick(floor(cells)));
    const glints = ramp(0.32, 0, fract(cells).sub(0.5).length()).mul(catching);
    return { needles: max(needle(0.95, 0), needle(-0.95, 9)), grain, glints };
}

/** Frost left in the air: it creeps out from a hard line of light, hangs there, and then breaks up and sinks. */
const createFrostTrails = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 0.95, uneven: 0.45, patches: 1.7, corners: 24, turns: false },
        // Only as wide as the frost can be by then.
        half: ({ age }) => age.mul(-7).exp().oneMinus().mul(0.4).add(0.06),
        drift({ place, age, seed }) {
            const pull = mx_noise_float(vec3(place.mul(1.1), seed, 3))
                .mul(0.9)
                .add(1);
            const sway = mx_noise_float(vec3(place.mul(1.6), seed, age.mul(1.5))).mul(age);
            // It sinks as snow does: gently at first, and to a rest.
            const sunk = ramp(0, 1.1, age).mul(0.32);
            return vec3(sway.mul(0.2), sunk.mul(pull).negate(), sway.mul(-0.2));
        },
        paint({ place, age, aged, strength, charged, seed, side, across }) {
            const { needles, grain, glints } = layFrost(vec2(place, across), seed);
            // Slowly on the move, so that it never stands still.
            const churn = mx_noise_float(vec3(place.mul(4), across.mul(5), seed.add(age.mul(1.8))));
            // Further out in some places than in others.
            const far = mx_noise_float(vec3(place.mul(2.3), seed, 17))
                .mul(0.14)
                .add(0.17);
            const grown = age
                .mul(-7)
                .exp()
                .oneMinus()
                .mul(far.add(charged.mul(0.07)))
                .add(0.015);
            const reach = abs(across).div(grown).oneMinus().max(-2);
            const broken = ramp(0.25, 1, aged).mul(1.75);
            // It thins out towards both of its ends, rather than stopping there at its full width.
            const left = reach
                .add(grain.mul(0.75))
                .add(churn.mul(0.35))
                .sub(broken)
                .sub(strength.oneMinus().mul(1.4));
            // Dense in the middle, and only wisps further out. Single needles stand out where it is thin.
            const cover = ramp(-0.1, 1.05, left.add(needles.mul(0.14)))
                .mul(grain.mul(0.6).add(0.62))
                .mul(ramp(1, 0.82, abs(side)));
            const line = ramp(0.024, 0.006, abs(across)).mul(age.mul(-11).exp());
            // Each catches the light at another moment.
            const turning = sin(age.mul(17).add(floor(place.mul(17)).mul(2.4)));
            const shine = glints
                .mul(ramp(-0.5, 0.1, reach.sub(broken.mul(0.4))))
                .mul(ramp(-0.2, 0.9, turning));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            return {
                color: mix(main, hot, needles.mul(cover).mul(0.5))
                    .mul(cover)
                    .add(hot.mul(line.mul(1.1).add(shine.mul(1.8)))),
                opacity: cover.mul(0.5).add(line.mul(0.5)),
            };
        },
    });

/** Frost around a point that faces the camera. `place` is the middle and size. `state` is a seed, progress and strength. */
function createFrostBursts(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, state.x);
    const point = uv().mul(2).sub(1);
    const away = point.length();
    const angle = atan(point.y, point.x);
    const direction = vec2(cos(angle), sin(angle));
    const progress = state.y;
    const { grain, glints } = layFrost(point.mul(0.8), state.x);
    // Lines that shoot out from the middle, some further than others.
    const lines = ramp(
        0.2,
        0,
        abs(mx_noise_float(vec3(direction.mul(6.5), away.mul(1.3).add(state.x)))),
    );
    const far = mx_noise_float(vec3(direction.mul(3), state.x.add(7)))
        .mul(0.4)
        .add(0.72);
    const grown = progress.mul(7).clamp(0, 1).oneMinus().max(0).pow(2).oneMinus();
    const reach = far.mul(grown).sub(away);
    // Then it breaks up, from the outside in.
    const broken = progress.mul(1.5).sub(0.35).add(away.mul(0.35));
    const left = ramp(0, 0.22, grain.mul(0.6).add(0.62).sub(broken));
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const cover = ramp(-0.05, 0.6, reach)
        .mul(grain.mul(0.5).add(0.5))
        .mul(lines.mul(0.5).add(0.75));
    const shown = cover.mul(left).mul(state.z);
    const shine = glints
        .mul(ramp(1, 0.6, away))
        .mul(progress.oneMinus())
        .mul(state.z);
    const flash = ramp(0.4, 0, away)
        .mul(ramp(0.3, 0, progress))
        .mul(0.8);
    material.colorNode = mix(main, hot, lines.mul(0.6))
        .mul(shown)
        .add(hot.mul(shine.mul(1.8).add(flash)));
    material.opacityNode = shown.mul(0.5).clamp(0, 1);
    const square = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, square, material, ['place', 'state', 'hot', 'main'], 128);
    layer.mesh.renderOrder = 7;
    return layer;
}

/** A clean, pale edge, with frost that spreads behind it and is gone from the inside out. */
const createFrostyBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.42,
        material: createSheerMaterial(),
        paint({ along, v, behind, progress, seed }) {
            const depth = v.oneMinus();
            // In metres, about, for a blade of the usual length.
            const at = vec2(along, depth.mul(1.35));
            const { needles, grain, glints } = layFrost(at, seed);
            const passed = ramp(0, 0.015, behind);
            const age = behind.max(0).mul(0.9).add(progress.mul(0.9));
            const reach = ramp(0, 0.5, age)
                .mul(1.05)
                .sub(ramp(0.35, 1.15, age).mul(1.2))
                .sub(depth)
                .add(grain.mul(0.4));
            const cover = ramp(-0.1, 0.8, reach)
                .mul(grain.mul(0.6).add(0.5))
                .mul(needles.mul(0.5).add(0.75));
            const frost = cover.mul(ramp(1, 0.96, v)).mul(ramp(0, 0.12, v));
            const line = ramp(0.93, 0.965, v)
                .mul(ramp(1, 0.985, v))
                .mul(ramp(1, 0.35, progress));
            const shine = glints.mul(ramp(-0.2, 0.2, reach)).mul(ramp(0, 0.2, v));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const shown = frost.mul(0.8).add(line).add(shine).clamp(0, 1);
            return {
                color: mix(main, hot, line.add(shine).add(needles.mul(0.4)).clamp(0, 1)).mul(
                    line.mul(0.35).add(shine.mul(1.2)).add(0.95),
                ),
                opacity: shown.mul(passed),
            };
        },
    });

/** Rime: it grows in needles from wherever it is thickest, and is gone from its edges inwards. */
const layColdTrace = (stage: Stage) =>
    createSweptFloor(stage, {
        ...{ lasts: 1.6, strays: 0.3 },
        paint({ ground, seed, noise, swept, part, since, aged, hot, main }) {
            const { needles, glints } = layFrost(ground.mul(0.6), seed);
            const grown = since.max(0).mul(-9).exp().oneMinus();
            const thick = noise.x
                .mul(0.7)
                .add(noise.y.mul(0.5))
                .add(swept.y.mul(0.6))
                .add(swept.w.mul(0.25));
            const reach = thick
                .add(grown.mul(0.25))
                .add(part.mul(0.45))
                .sub(0.2)
                .sub(aged.mul(aged));
            // A thin veil, and feathers of ice where there is more of it.
            const veil = ramp(-0.15, 0.7, reach);
            const feathers = needles.mul(ramp(0.05, 0.6, reach));
            const shine = glints.mul(ramp(0.1, 0.4, reach));
            return {
                light: main
                    .mul(veil.mul(0.2))
                    .add(mix(main, hot, 0.6).mul(feathers.mul(0.3)))
                    .add(hot.mul(shine.mul(0.8))),
                floor: veil.mul(0.3).oneMinus(),
            };
        },
    });
