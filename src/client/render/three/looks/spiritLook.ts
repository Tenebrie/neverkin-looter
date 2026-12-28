import * as THREE from 'three/webgpu';
import {
    abs,
    atan,
    cos,
    mix,
    mx_fractal_noise_float,
    mx_noise_float,
    sin,
    uv,
    vec3,
} from 'three/tsl';
import { createBillboard } from '../billboard.ts';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createSweptAir } from '../sweptAir.ts';
import { createSweptFloor } from '../sweptFloor.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, createStream } from '../stage.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import type { Look } from './elementLook.ts';
import { getLaid, getPointAlong, getPower } from './elementLook.ts';

type Point = readonly [number, number, number];

/** Haunts: two strands of mist that weave around each other, hang in the air longest of all, and wisps that wander off. */
export function createSpiritLook(stage: Stage): Look {
    const layMist = createMistTrails(stage);
    const veils = stage.layer(createVeils(stage.scene));
    const blades = stage.layer(createMistyBlades(stage.scene));

    /** Goes its own way, slowly, with a tail. */
    const release = (
        theme: Parameters<Look['spark']>[0],
        position: Point,
        [x, y, z]: Point,
        { size = 0.1, life = 1, delay = 0 } = {},
    ) =>
        stage.particles.emit('wisps', {
            ...{ position, delay, velocity: [x, y, z] },
            life: life * between(0.75, 1.15),
            size: size * between(0.7, 1.2),
            color: rgb(Math.random() < 0.35 ? theme.hot : theme.main, between(0.5, 0.95)),
            ...{ drag: 2.2, gravity: -0.5, swirl: 1.5, stretch: 0.2 },
        });

    const swept = {
        air: createSweptAir(stage, { fine: 3.5, torn: 0.2, sways: 0.4, much: 0.6, hot: 0.4 }),
        trace: laySpiritTrace(stage),
    };

    return {
        swept,
        ground: 'untouched',
        /** Hardly there: a light without a shape. */
        body({ theme }) {
            const [one, other] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, thick, shown } = flying;
                const strength = getPower(flying) * shown;
                for (const [ahead, size, color, bright] of [
                    [0.1, 3, one, 0.5],
                    [-0.2, 4.2, other, 0.4],
                ] as const) {
                    const [r, g, b] = color;
                    const lit = bright * strength;
                    stage.glows.add(
                        [...getPointAlong(flying, length * ahead), thick * size],
                        [r * lit, g * lit, b * lit, 0],
                    );
                }
            };
        },
        bright: 0.7,
        pull: -3.5,

        /** Two small lights that circle each other. */
        coating({ theme, seed, size = 1 }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { yaw, flown, length, shown } = flying;
                const power = getPower(flying);
                for (const [side, color] of [
                    [1, hot],
                    [-1, main],
                ] as const) {
                    const turned = seed + flown * 2.1 + (side > 0 ? 0 : Math.PI);
                    const [x, y, z] = getPointAlong(flying, length * (0.1 * side - 0.1));
                    const aside = Math.cos(turned) * 0.05 * size;
                    const strength = 0.3 * power * shown;
                    stage.glows.add(
                        [
                            x - Math.sin(yaw) * aside,
                            y + Math.sin(turned) * 0.05 * size,
                            z + Math.cos(yaw) * aside,
                            0.28 * size,
                        ],
                        [color[0] * strength, color[1] * strength, color[2] * strength, 0],
                    );
                }
            };
        },

        trail({ theme, share, size = 1, ...way }) {
            const drawMist = layMist({ hot: rgb(theme.hot), main: rgb(theme.main), ...way, size });
            const wisps = createStream(13 * share * size);
            return (flying, seconds) => {
                drawMist(getLaid(flying, flying.length * 0.3));
                const { yaw } = flying;
                for (let i = wisps(seconds); i > 0; i--)
                    release(
                        theme,
                        getPointAlong(flying, -between(0.2, 1) * size),
                        [Math.cos(yaw) * 1.6, between(-0.2, 0.5), Math.sin(yaw) * 1.6],
                        { size: 0.075 * size },
                    );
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

        /** A few wisps that are left behind. */
        spark(theme, { position, velocity, delay = 0 }) {
            if (Math.random() < 0.72) return;
            const [x, y, z] = velocity;
            release(theme, position, [x * 0.3, y * 0.2, z * 0.3], { size: 0.06, life: 0.8, delay });
        },

        fleck(theme, { position, velocity, life, size, delay = 0 }) {
            const [x, y, z] = velocity;
            release(theme, position, [x * 0.8, y * 0.35, z * 0.8], {
                ...{ size: size * 1.25, life: life * 1.1, delay },
            });
        },

        /** Veils that turn in on themselves one above the other, and a crowd of wisps let go. */
        blast({ theme, position: { x, y }, radius }, { seed, share }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const much = Math.sqrt(share);
            for (let i = Math.ceil(15 * radius * share); i > 0; i--) {
                const angle = between(0, Math.PI * 2);
                const fast = between(0.8, 2.6) * radius;
                release(
                    theme,
                    [x + Math.cos(angle) * 0.3, between(0.3, 1), y + Math.sin(angle) * 0.3],
                    [Math.cos(angle) * fast, between(0.2, 1.4), Math.sin(angle) * fast],
                    { size: 0.17, life: 1.5 },
                );
            }
            return ({ progress }) => {
                for (const [begins, wide, height] of [
                    [0, 1.25, 0.5],
                    [0.15, 0.9, 1],
                ] as const) {
                    const own = (progress - begins) / (1 - begins);
                    if (own <= 0) continue;
                    veils.add(
                        [x, height + own * 0.7, y, radius * wide],
                        [seed + begins * 20, own, much, 0],
                        ...[hot, main],
                    );
                }
            };
        },

        /** A veil that opens around whoever is hit, and wisps that pass through them and on. */
        hit({ theme, position, level, facing }, { share, seed, isBlow, size: large }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const size = (isBlow ? 1.1 : 0.9) * large;
            for (let i = Math.ceil((isBlow ? 7 : 5) * share); i > 0; i--) {
                const angle = facing + between(-0.7, 0.7);
                const fast = between(2, 5);
                release(
                    theme,
                    [
                        position.x + between(-0.15, 0.15),
                        level + between(-0.2, 0.2),
                        position.y + between(-0.15, 0.15),
                    ],
                    [Math.cos(angle) * fast, between(-0.1, 0.9), Math.sin(angle) * fast],
                    { size: 0.11 },
                );
            }
            return ({ position: { x, y }, level, progress }) =>
                veils.add(
                    [x, level + progress * 0.25, y, size],
                    [seed, progress, 0.6 + 0.4 * share, 0],
                    ...[hot, main],
                );
        },
    };
}

/** Mist that weaves: faint at first, then it opens, and thins out without ever having an edge. */
const createMistTrails = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 1.22, uneven: 0.3, patches: 0.8, corners: 48, turns: false },
        half: ({ age }) => age.mul(-4).exp().oneMinus().mul(0.27).add(0.13),
        drift({ place, age, seed }) {
            const calm = age.mul(-2.5).exp().oneMinus();
            const slow = sin(place.mul(1.15).add(seed).add(age.mul(1.3)));
            const aside = cos(place.mul(0.9).add(seed.mul(2)).sub(age))
                .mul(calm)
                .mul(0.13);
            return vec3(aside, slow.mul(calm).mul(0.17).add(age.mul(0.14)), aside.negate());
        },
        paint({ place, age, aged, charged, seed, side, across }) {
            const opened = age.mul(-3.5).exp().oneMinus();
            const phase = place.mul(2.3).add(seed).sub(age.mul(1.7));
            // Long along the way, as mist is drawn out by whatever passes.
            const veil = mx_fractal_noise_float(
                vec3(place.mul(1.5).sub(age.mul(0.5)), across.mul(6), seed.add(age.mul(0.9))),
                2,
            );
            const strand = (turned: number) => {
                const at = sin(phase.add(turned)).mul(opened.mul(0.15).add(0.02));
                const wide = opened.mul(0.085).add(0.026).add(charged.mul(0.02));
                const away = across.sub(at).div(wide);
                // The one in front is the brighter one.
                const near = cos(phase.add(turned)).mul(0.3).add(0.7);
                return away.mul(away).negate().exp().mul(near);
            };
            const [one, other] = [strand(0), strand(Math.PI)];
            const left = aged.oneMinus().max(0).pow(1.25);
            const thick = one
                .add(other)
                .mul(veil.mul(1.1).add(0.8).clamp(0, 1.4))
                .mul(ramp(1, 0.65, abs(side)))
                .mul(left);
            const fresh = age.mul(-7).exp();
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            return {
                color: mix(main, hot, one.mul(0.35).add(fresh.mul(0.4)).clamp(0, 1))
                    .mul(thick)
                    .mul(fresh.mul(0.5).add(0.62)),
                opacity: thick.mul(0.24),
            };
        },
    });

/** Mist that turns in on itself, seen from the front. `place` is the middle and size. `state` is a seed, progress and strength. */
function createVeils(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, state.x);
    const point = uv().mul(2).sub(1);
    const away = point.length();
    const progress = state.y;
    const angle = atan(point.y, point.x);
    const wound = angle.mul(2).add(away.mul(5)).sub(progress.mul(4)).add(state.x);
    const arms = sin(wound).mul(0.5).add(0.5).max(0).pow(1.6);
    const veil = mx_fractal_noise_float(
        vec3(cos(wound).mul(0.8), away.mul(4).sub(progress.mul(2)), state.x.add(progress)),
        2,
    );
    const open = progress.oneMinus().max(0).pow(2.5).oneMinus().mul(0.62).add(0.12);
    const ring = away.sub(open).div(0.24);
    const thick = ring
        .mul(ring)
        .negate()
        .exp()
        .mul(arms.mul(0.85).add(0.2))
        .mul(veil.add(0.75).clamp(0, 1.4))
        .mul(ramp(1, 0.72, away));
    const heart = ramp(0.45, 0, away)
        .mul(ramp(0.45, 0, progress))
        .mul(0.7);
    const left = progress.oneMinus().max(0).pow(1.2).mul(state.z);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    material.colorNode = mix(main, hot, thick.mul(0.4).clamp(0, 1))
        .mul(thick)
        .add(hot.mul(heart))
        .mul(left);
    material.opacityNode = thick.mul(0.28).mul(left).clamp(0, 1);
    const square = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, square, material, ['place', 'state', 'hot', 'main'], 128);
    layer.mesh.renderOrder = 7;
    return layer;
}

/** A wide veil without a hard line, which drifts in behind the blade and stays longest where it was thickest. */
const createMistyBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.6,
        material: createSheerMaterial(),
        paint({ along, v, behind, progress, seed }) {
            const depth = v.oneMinus();
            const age = behind.max(0).mul(0.7).add(progress.mul(0.9));
            const veil = mx_fractal_noise_float(
                vec3(along.mul(0.62).sub(progress.mul(1.5)), depth.mul(5).sub(age.mul(1.2)), seed),
                3,
            );
            const wave = mx_noise_float(vec3(along.mul(0.46), seed, progress.mul(2))).mul(0.12);
            const strand = (at: number, wide: number) => {
                const away = depth.sub(age.mul(at)).sub(0.14).sub(wave).div(wide);
                return away.mul(away).negate().exp();
            };
            const thick = strand(0.15, 0.12)
                .add(strand(0.62, 0.17).mul(0.7))
                .mul(veil.mul(1.2).add(0.75).clamp(0, 1.3))
                .mul(ramp(0, 0.07, depth))
                .mul(ramp(1, 0.75, depth));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const left = ramp(1.1, 0.2, age).mul(ramp(-0.01, 0.12, behind));
            return {
                color: mix(main, hot, thick.mul(0.6).clamp(0, 1)),
                opacity: thick.mul(left).mul(0.72),
            };
        },
    });

/** Mist that stays on the floor, curls and thins out. */
const laySpiritTrace = (stage: Stage) =>
    createSweptFloor(stage, {
        ...{ lasts: 1.3, strays: 0.3 },
        paint({ noise, swept, part, since, aged, hot, main }) {
            const turns = sin(since.mul(2.2).add(noise.x.mul(5))).mul(0.25);
            const curl = noise.x
                .mul(0.8)
                .add(swept.x.mul(0.8))
                .add(noise.y.mul(turns.add(0.4)));
            const mist = ramp(-0.35, 0.65, curl.add(part.mul(0.3)).sub(aged.mul(0.5)));
            const wisps = ramp(-0.1, 0.5, swept.y.add(noise.y.mul(0.5))).mul(mist);
            return {
                light: main.mul(mist.mul(0.17)).add(mix(main, hot, 0.4).mul(wisps.mul(0.16))),
                floor: mist.mul(0.25).oneMinus(),
            };
        },
    });
