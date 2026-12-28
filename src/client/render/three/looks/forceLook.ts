import * as THREE from 'three/webgpu';
import { abs, fract, max, mix, mx_noise_float, sign, uv, vec3 } from 'three/tsl';
import { createBentAir, getPush } from '../bentAir.ts';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createSweptAir } from '../sweptAir.ts';
import { createSweptFloor } from '../sweptFloor.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { createPressureRings } from '../pressureRings.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut } from '../stage.ts';
import type { TrailSpot } from '../trailRibbons.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import type { Look } from './elementLook.ts';
import { createLightBody, getLaid, getPointAlong, getPower } from './elementLook.ts';

/** Metres between two rings of pressure, about, and the seconds that one lasts. */
const APART = 1.15;
const LASTS = 0.42;

/** Pushes the air aside: a bow wave, a wake that opens on both sides of its way, and rings of pressure. It bends the picture. */
export function createForceLook(stage: Stage): Look {
    const layWake = createWakes(stage);
    const bows = createBowWaves(stage);
    const rings = createPressureRings(stage);
    const blades = stage.layer(createPressedBlades(stage.scene));

    const swept = {
        air: createSweptAir(stage, { fine: 4, torn: 0, sways: 0, much: 0.55, hot: 0.6 }),
        trace: layForceTrace(stage),
    };

    return {
        swept,
        ground: 'untouched',
        body: createLightBody(stage, { bright: 0.5, wide: 0.6, sharp: 1 }),
        bright: 0.8,
        pull: 0,

        coating({ theme, seed, size = 1 }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, shown } = flying;
                const power = getPower(flying);
                bows.add(
                    [...getPointAlong(flying, length * 0.62), seed],
                    [...getPointAlong(flying, -length * 0.5), (0.3 + 0.05 * power) * size],
                    [shown, power, 0, 0],
                    hot,
                    main,
                );
            };
        },

        trail({ theme, seed, share, size = 1, ...way }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const drawWake = layWake({ hot, main, seed, ...way, size });
            let left: { at: readonly [number, number, number]; born: number; wide: number }[] = [];
            let next = 0.7;
            return (flying) => {
                const laid = getLaid(flying, 0.2);
                drawWake(laid);
                if (laid && laid.place > next) {
                    next = laid.place + APART * between(0.8, 1.25);
                    const wide = between(0.36, 0.5) * (0.75 + 0.25 * share) * flying.shown;
                    left.push({ at: laid.at, born: stage.clock, wide: wide * size });
                }
                left = left.filter(({ born }) => stage.clock - born < LASTS);
                for (const { at, born, wide } of left) {
                    const progress = (stage.clock - born) / LASTS;
                    const radius = wide * (0.15 + 0.85 * easeOut(progress));
                    rings.add(
                        [...at, radius],
                        [flying.yaw, flying.pitch, 0.075 * size, seed + born],
                        [(1 - progress) ** 1.5 * 0.9, 1, 0, 0],
                        ...[hot, main],
                    );
                }
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ x, y, height, facing, radius, arc, turn, weapon, progress }) =>
                blades.add(
                    [x, height, y, facing],
                    [radius * 1.04, arc * 1.15, 0.5, 1],
                    [progress, seed, 1, turn],
                    [weapon.reach, weapon.height, 0, 0],
                    ...[hot, main],
                );
        },

        /** Hardly any light: a dent in the air here and there. */
        spark(theme, { position, delay = 0 }) {
            if (Math.random() < 0.85) return;
            stage.particles.emit('pulses', {
                ...{ position, delay, velocity: [0, 0, 0] },
                life: between(0.14, 0.26),
                size: between(0.1, 0.2),
                color: rgb(theme.main, 0.8),
            });
        },

        /** Air that is pressed together, and springs open again where it stops. */
        fleck(theme, { position, velocity, life, size, delay = 0 }) {
            if (Math.random() < 0.7) return;
            const [x, y, z] = velocity;
            stage.particles.emit('pulses', {
                ...{ position, delay },
                velocity: [x, y * 0.5, z],
                life: life * between(0.35, 0.6),
                size: size * between(2.4, 4.2),
                color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(0.6, 1)),
                drag: 5,
            });
        },

        /** The air bursts open: fronts that run over the ground one after the other, and one that rises. */
        blast(effect, { seed, share }) {
            const { theme, radius } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const much = Math.sqrt(share);
            return ({ position: { x, y }, progress }) => {
                for (const [begins, wide, height] of [
                    [0, 1.05, 0.2],
                    [0.12, 0.8, 0.55],
                    [0.24, 0.5, 1.1],
                ] as const) {
                    const own = (progress - begins) / (1 - begins);
                    if (own <= 0) continue;
                    const out = easeOut(own);
                    rings.add(
                        [x, height * (0.4 + out), y, radius * wide * (0.12 + 0.88 * out)],
                        // Lying, as their direction is straight up.
                        [0, Math.PI / 2, 0.3 * radius * (1 - 0.5 * own), seed + begins],
                        [(1 - own) ** 1.3 * much, 1.8, 0, 0],
                        ...[hot, main],
                    );
                }
            };
        },

        /** Two rings that go on through whoever is hit, and one that runs over the ground. */
        hit({ theme, facing }, { share, seed, isBlow, size: large }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const size = (isBlow ? 1.15 : 0.95) * (0.65 + 0.35 * share) * large;
            const [dx, dz] = [Math.cos(facing), Math.sin(facing)];
            return ({ position: { x, y }, level, progress }) => {
                for (const [begins, ahead, wide] of [
                    [0, -0.15, 1],
                    [0.14, 0.5, 0.75],
                    [0.28, 1.05, 0.5],
                ] as const) {
                    const own = (progress - begins) / (1 - begins);
                    if (own <= 0) continue;
                    const out = ahead + 0.25 * easeOut(own);
                    rings.add(
                        [
                            x + dx * out,
                            level,
                            y + dz * out,
                            size * wide * (0.2 + 0.8 * easeOut(own)),
                        ],
                        [facing, 0, 0.16 * wide * size, seed + begins],
                        [(1 - own) ** 1.4 * share, 1.6, 0, 0],
                        ...[hot, main],
                    );
                }
                stage.rings.add([x, y, size, 0], [progress, seed, 0.7 * share, 0], main, main);
            };
        },
    };
}

/** How far to each side the wake has opened by now, in metres. */
const getOpened = ({ place, age, charged, seed }: TrailSpot) =>
    age
        .mul(-5.5)
        .exp()
        .oneMinus()
        .mul(charged.mul(0.12).add(0.4))
        .mul(
            mx_noise_float(vec3(place.mul(1.3), seed, 5))
                .mul(0.3)
                .add(1),
        )
        .add(0.03);

/**
 * The air on both sides of where something flew through. Each side is a front that moves away from the middle, so that
 * together they open like the wake of a boat, but every spot of them only ever moves outwards.
 */
const createWakes = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 0.55, uneven: 0.35, patches: 1.1, corners: 32, turns: false },
        half: (spot) => getOpened(spot).add(0.12),
        drift: () => vec3(0, 0, 0),
        paint(spot) {
            const { place, age, aged, across, seed } = spot;
            const away = abs(across).sub(getOpened(spot));
            const left = aged.oneMinus().max(0);
            // Thin in front, where the air is pressed, and dark behind that, where it is missing.
            // Stronger here and weaker there, on each side by itself.
            const swells = ramp(
                -0.55,
                0.3,
                mx_noise_float(vec3(place.mul(0.95), sign(across).mul(4), seed)),
            );
            const front = ramp(0.034, 0, abs(away)).mul(left.max(0).pow(1.3)).mul(swells);
            const glow = ramp(0.1, 0, abs(away.sub(0.01))).mul(left.mul(left));
            const hollow = ramp(-0.16, -0.02, away)
                .mul(ramp(0.015, -0.02, away))
                .mul(left);
            const middle = ramp(0.05, 0, abs(across)).mul(age.mul(-16).exp());
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            return {
                color: mix(main, hot, front.mul(0.7))
                    .mul(front.mul(0.42))
                    .add(main.mul(glow.mul(swells).mul(0.13)))
                    .add(main.mul(middle.mul(0.35))),
                opacity: hollow.mul(0.42).add(front.mul(0.15)),
            };
        },
        /** Outwards at both fronts. */
        push(spot) {
            const near = spot.across.abs().sub(getOpened(spot)).div(0.075);
            return near
                .mul(near)
                .negate()
                .exp()
                .mul(sign(spot.across))
                .mul(spot.aged.oneMinus().max(0).pow(1.2))
                .mul(0.08);
        },
    });

/**
 * The air pressed together ahead of something. `tip` is its foremost point and a seed, `back` where nothing is left of
 * it and half its width. `state` is how much of it there is, and how strong it is.
 */
function createBowWaves(stage: Stage) {
    const [tip, back, state] = [four('tip'), four('back'), four('state')];
    const place = createRibbon(
        (part) => mix(tip.xyz, back.xyz, part),
        () => back.w,
    );
    const v = uv().y.mul(2).sub(1);
    // A bow: foremost in the middle, and swept back to the sides.
    const behind = uv().x.sub(v.mul(v).mul(0.75)).sub(0.08);
    const sides = ramp(1, 0.55, abs(v));
    const line = ramp(0.085, 0, abs(behind)).mul(sides);
    const hollow = ramp(-0.02, 0.06, behind)
        .mul(ramp(0.45, 0.05, behind))
        .mul(sides);
    const material = createSheerMaterial();
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    material.vertexNode = place;
    material.colorNode = mix(main, hot, line)
        .mul(line.mul(0.55).add(hollow.mul(0.12)))
        .mul(state.x)
        .mul(state.y);
    material.opacityNode = max(hollow.mul(0.35), line.mul(0.4)).mul(state.x);
    const strip = new THREE.PlaneGeometry(1, 1, 4, 1);
    const names = ['tip', 'back', 'state', 'hot', 'main'];
    const layer = stage.layer(createLayer(stage.scene, strip, material, names, 256));
    layer.mesh.renderOrder = 6;

    const lens = ramp(-0.05, 0.12, behind)
        .mul(ramp(0.8, 0.1, behind))
        .mul(sides);
    const push = getPush(tip.xyz.sub(back.xyz), tip.xyz, v.mul(lens).mul(state.x).mul(0.11));
    stage.bend(layer, createBentAir(place, push));
    return layer;
}

/** A front of pressed air that runs ahead of the blade, and echoes of it further in. */
const createPressedBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.5,
        material: createSheerMaterial(),
        paint({ along, v, behind, progress, seed }) {
            const depth = v.oneMinus();
            const age = behind.max(0).mul(0.7).add(progress.mul(0.9));
            const uneven = mx_noise_float(vec3(along.mul(0.77), seed, progress)).mul(0.05);
            // Each echo is further in the longer it has been.
            const echo = (index: number) => {
                const at = age
                    .mul(0.42 * index)
                    .add(0.045)
                    .add(uneven.mul(index));
                return {
                    line: ramp(0.03, 0.004, abs(depth.sub(at))).mul(0.85 ** index),
                    hollow: ramp(at.add(0.17), at.add(0.02), depth)
                        .mul(ramp(at.sub(0.01), at.add(0.02), depth))
                        .mul(0.85 ** index),
                };
            };
            const all = [0, 1, 2].map(echo);
            const line = all.reduce((sum, one) => sum.add(one.line), all[0]!.line.mul(0.5));
            const hollow = all.reduce((sum, one) => max(sum, one.hollow), all[0]!.hollow);
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const left = ramp(1, 0.25, age).mul(ramp(0, 0.02, behind));
            const shown = max(line, hollow.mul(0.42)).clamp(0, 1);
            return {
                color: mix(main.mul(0.12), mix(main, hot, 0.55).mul(1.15), line.clamp(0, 1)),
                opacity: shown.mul(left),
            };
        },
    });

/** Rings of pressed air that run out over the floor one behind the other, however far that is. */
const layForceTrace = (stage: Stage) =>
    createSweptFloor(stage, {
        ...{ lasts: 0.6, strays: 0.04 },
        paint({ out, lags, since, aged, noise, isAhead, hot, main }) {
            const waves = fract(
                out.add(lags.mul(1.6)).add(noise.x.mul(0.05)).sub(since.mul(4.5)).div(0.62),
            );
            const line = ramp(0.78, 0.97, waves)
                .max(0)
                .pow(1.6)
                .mul(ramp(1, 0.97, waves));
            const left = aged.oneMinus().max(0).pow(1.5);
            return {
                light: mix(main, hot, line.mul(0.5)).mul(
                    line.mul(left).mul(isAhead.mul(-0.32).add(0.5)),
                ),
                floor: waves.mul(waves).mul(left).mul(-0.45).add(1),
            };
        },
    });
