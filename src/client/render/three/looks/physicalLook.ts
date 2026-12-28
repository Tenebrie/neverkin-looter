import * as THREE from 'three/webgpu';
import { abs, floor, fract, max, mix, mx_noise_float, sin, uv, vec3 } from 'three/tsl';
import { createBillboard } from '../billboard.ts';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createSweptAir } from '../sweptAir.ts';
import { createSweptFloor } from '../sweptFloor.ts';
import { pick } from '../tendrils.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, easeOut, TAU } from '../stage.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import { breakUnderSlams } from './dents.ts';
import type { Look } from './elementLook.ts';
import type { GroundLook } from './groundLook.ts';
import { createLightBody, getLaid, getPointAlong, getPower, glance } from './elementLook.ts';

type Value = THREE.Node<'float'>;
type Point = readonly [number, number, number];

/** What a spark cools to: the pale straw of steel on a whetstone. */
const STRAW = 0xffd9a0;

/** Steel that has just been sharpened: a cut in the air as thin as an edge, brushed metal that light runs over, and sparks. */
export function createPhysicalLook(stage: Stage, layDent: GroundLook['leave']): Look {
    const layCut = createCutTrails(stage);
    const glints = stage.layer(createGlints(stage.scene));
    const cuts = stage.layer(createCuts(stage.scene));
    const blades = stage.layer(createBrushedBlades(stage.scene));

    /** Off the whetstone: fast, thin, and gone before it lands. */
    const strike = (
        theme: Parameters<Look['spark']>[0],
        position: Point,
        velocity: Point,
        delay = 0,
    ) =>
        stage.particles.emit('sparks', {
            ...{ position, velocity, delay },
            life: between(0.16, 0.42),
            size: between(0.011, 0.022),
            color:
                Math.random() < 0.3 ? rgb(STRAW, between(2, 4)) : rgb(theme.hot, between(2.5, 5.5)),
            ...{ drag: 2.2, gravity: 13, stretch: 0.045 },
        });

    const swept = {
        air: createSweptAir(stage, { fine: 15, torn: 0.4, sways: 0.03, much: 1, hot: 1 }),
        trace: layPhysicalTrace(stage),
    };

    return {
        swept,
        ground: breakUnderSlams(layDent),
        body: createLightBody(stage, { bright: 1.5, wide: 0.55, sharp: 1 }),
        bright: 0.55,
        pull: 4,

        /** The light that catches on its point, now more and now less, as a blade turns. */
        coating({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, thick, flown, shown } = flying;
                const catches = 0.55 + 0.45 * Math.sin(flown * 1.9 + seed * 3) ** 3;
                glints.add(
                    [
                        ...getPointAlong(flying, length * 0.42),
                        thick * (2.6 + 2.4 * catches) * getPower(flying),
                    ],
                    [0.35 + seed, 0.9 * catches * shown, 0, 0],
                    ...[hot, main],
                );
            };
        },

        trail({ theme, share, size = 1, ...way }) {
            const drawCut = layCut({ hot: rgb(theme.hot), main: rgb(theme.main), ...way, size });
            const sparks = createStream(60 * share * size);
            return (flying, seconds) => {
                drawCut(getLaid(flying, 0.2));
                const [dx, dz] = [Math.cos(flying.yaw), Math.sin(flying.yaw)];
                for (let i = sparks(seconds); i > 0; i--) {
                    // To both sides, and left behind.
                    const aside = between(1.2, 3.6) * (Math.random() < 0.5 ? -1 : 1);
                    strike(theme, getPointAlong(flying, -between(0, 0.5) * size), [
                        dx * 3 - dz * aside,
                        between(-0.4, 2.4),
                        dz * 3 + dx * aside,
                    ]);
                }
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ x, y, height, facing, radius, arc, turn, weapon, progress }) =>
                blades.add(
                    [x, height, y, facing],
                    [radius, arc * 1.15, 0.5, 1],
                    [progress, seed, 1, turn],
                    [weapon.reach, weapon.height, 0, 0],
                    ...[hot, main],
                );
        },

        spark(theme, { position, velocity: [x, y, z], delay = 0 }) {
            strike(theme, position, [x * 1.25, y, z * 1.25], delay);
        },

        /** A splinter of steel that flashes as it turns, and a few sparks. */
        fleck(theme, { position, velocity: [x, y, z], life, size, delay = 0 }) {
            stage.particles.emit('shards', {
                ...{ position, delay, velocity: [x * 0.9, y * 0.8, z * 0.9] },
                life: life * between(0.5, 0.8),
                size: size * between(0.3, 0.6),
                color: rgb(theme.main, between(0.7, 1.6)),
                ...{ drag: 1, gravity: 16 },
            });
            for (let i = 0; i < 2; i++)
                strike(
                    theme,
                    position,
                    [x * between(0.8, 1.5), y * between(0.5, 1), z * between(0.8, 1.5)],
                    delay,
                );
        },

        /** Many clean cuts out of one point, in a shower of sparks. */
        blast({ theme, position, radius }, { seed, share }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const { x, y } = position;
            for (let i = Math.ceil(80 * radius * share); i > 0; i--) {
                const angle = between(0, TAU);
                const fast = between(2, 7.5) * radius;
                strike(
                    theme,
                    [x, 0.6, y],
                    [Math.cos(angle) * fast, between(0.5, 4) * radius, Math.sin(angle) * fast],
                );
            }
            const count = Math.max(3, Math.ceil(7 * Math.sqrt(share)));
            return ({ progress }) => {
                for (let i = 0; i < count; i++) {
                    const own = Math.min(1, Math.max(0, progress * 1.5 - (i / count) * 0.35));
                    if (own <= 0 || own >= 1) continue;
                    const angle = seed + i * 2.4;
                    const off = radius * 0.3 * Math.sin(seed * 5 + i * 1.7);
                    cuts.add(
                        [x + Math.cos(angle) * off, 0.8, y + Math.sin(angle) * off, radius * 1.05],
                        [seed + (i * Math.PI) / count, own, 0.55 + 0.45 * share, seed + i],
                        ...[hot, main],
                    );
                }
                const left = Math.max(0, 1 - progress * 2.5);
                if (left > 0)
                    glints.add([x, 0.8, y, radius * 0.9], [seed, left ** 2, 0, 0], ...[hot, main]);
            };
        },

        /** One clean cut straight through, a glint where it ends, and sparks that way. */
        hit(effect, { share, seed, isBlow, size: large }) {
            const { theme, position, level, facing } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const side = Math.floor(seed * 7) % 2 === 0 ? 1 : -1;
            const tilt = side * (0.55 + Math.sin(seed * 5) * 0.35);
            const size = (isBlow ? 1.05 : 0.85) * large;
            for (let i = Math.ceil((isBlow ? 22 : 15) * share); i > 0; i--) {
                const angle = glance(facing, side);
                const fast = between(4, 13);
                strike(
                    theme,
                    [position.x, level + between(-0.08, 0.08), position.y],
                    [Math.cos(angle) * fast, between(0, 4.5), Math.sin(angle) * fast],
                );
            }
            return ({ position: { x, y }, level, progress }) => {
                cuts.add(
                    [x, level, y, size],
                    [tilt, progress, 0.65 + 0.35 * share, seed],
                    ...[hot, main],
                );
                const left = Math.max(0, 1 - progress * 1.6);
                if (left > 0)
                    glints.add(
                        [x, level, y, size * 0.5 * easeOut(Math.min(1, progress * 8))],
                        [tilt, left ** 2 * share, 0, 0],
                        ...[hot, main],
                    );
            };
        },
    };
}

/**
 * Brushed steel: dark where nothing is reflected in it and white where the light is, with fine scratches all along it.
 * `along` and `across` are in metres, and `light` moves what is reflected.
 */
function paintSteel(along: Value, across: Value, light: Value, seed: Value) {
    const scratches = mx_noise_float(vec3(along.mul(1.3), across.mul(95), seed));
    const band = sin(along.mul(2.1).add(across.mul(9)).add(light).add(scratches.mul(0.9)));
    const reflected = ramp(-0.35, 1, band);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    // Bluish in the dark, as the sky in it is.
    const dark = main.mul(vec3(0.13, 0.17, 0.25));
    const color = mix(dark, main.mul(0.8), reflected).add(
        hot.mul(reflected.max(0).pow(5).mul(0.75)),
    );
    return { color, scratches };
}

/** A cut that stays in the air: wide for a moment, then it closes to a line as thin as a hair, which goes last. */
const createCutTrails = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 0.6, uneven: 0.3, patches: 0.8, corners: 6, turns: false },
        half: ({ charged }) => charged.mul(0.03).add(0.1),
        drift: () => vec3(0, 0, 0),
        paint({ place, age, aged, strength, charged, seed, across }) {
            const open = aged.oneMinus().max(0).pow(2.2).mul(charged.mul(0.02).add(0.075));
            // Sharp below, where the edge is, and ground thinner and thinner above it.
            const inside = ramp(open.add(0.004), open.sub(0.008), abs(across));
            const { color, scratches } = paintSteel(place, across, age.mul(-13), seed);
            const worn = ramp(0.9, 0.2, aged.add(scratches.mul(0.5)));
            const sheet = inside.mul(worn).mul(ramp(0.004, 0.02, open));
            const line = abs(across)
                .div(aged.oneMinus().mul(0.007).add(0.004))
                .max(0)
                .pow(2)
                .negate()
                .exp()
                .mul(aged.oneMinus().max(0).pow(1.2));
            // Light runs along it, after what made it.
            const runs = fract(place.mul(0.22).sub(age.mul(2.6)).add(seed));
            const gleam = ramp(0.8, 0.97, runs).mul(ramp(1, 0.97, runs));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const shown = max(sheet.mul(0.85), line.mul(0.6)).mul(strength);
            return {
                color: color
                    .mul(sheet)
                    .add(mix(main, hot, line).mul(line.mul(gleam.mul(1.4).add(0.9))))
                    .mul(strength),
                opacity: shown,
            };
        },
    });

/** A star with four thin points, as light on polished metal. `state` is how far it is turned and its brightness. */
function createGlints(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, state.x, 0.4);
    const point = uv().mul(2).sub(1);
    const ray = (along: Value, across: Value, length: number) => {
        const far = abs(along).div(length).oneMinus().max(0);
        return abs(across)
            .div(far.mul(far).mul(0.05).add(0.004))
            .max(0)
            .pow(2)
            .negate()
            .exp()
            .mul(far);
    };
    const star = ray(point.x, point.y, 1).add(ray(point.y, point.x, 0.6));
    const heart = point.length().mul(-9).exp();
    const shown = star
        .add(heart)
        .mul(ramp(1, 0.8, point.length()))
        .mul(state.y);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    material.colorNode = mix(main, hot, ramp(0.1, 0.7, shown)).mul(shown.mul(1.5));
    material.opacityNode = shown.mul(0.3).clamp(0, 1);
    const square = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, square, material, ['place', 'state', 'hot', 'main'], 384);
    layer.mesh.renderOrder = 7;
    return layer;
}

/**
 * Straight cuts that face the camera, from one end to the other in an instant. `place` is the middle and half the length.
 * `state` is how far it is turned, its progress, its strength and a seed.
 */
function createCuts(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, state.x);
    const point = uv().mul(2).sub(1);
    const progress = state.y;
    const at = point.x.mul(0.5).add(0.5);
    const drawn = ramp(0, 0.1, progress.mul(8).sub(at));
    // Pointed at both ends, open in the middle, and closing.
    const lens = point.x.mul(point.x).oneMinus().max(0);
    const open = lens.mul(progress.oneMinus().max(0).pow(2.5)).mul(0.11);
    const away = abs(point.y);
    const inside = ramp(open.add(0.008), open.sub(0.012), away).mul(ramp(0.004, 0.02, open));
    const { color } = paintSteel(
        point.x.mul(place.w),
        point.y.mul(place.w),
        progress.mul(-9),
        state.w,
    );
    const line = away
        .div(lens.mul(0.019).add(0.004))
        .max(0)
        .pow(2)
        .negate()
        .exp()
        .mul(lens.max(0).pow(0.6))
        .mul(progress.oneMinus().max(0).pow(1.3));
    const glow = away.mul(-16).exp().mul(lens).mul(progress.oneMinus().max(0).pow(3)).mul(0.3);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const shown = drawn.mul(state.z);
    material.colorNode = color
        .mul(inside)
        .add(hot.mul(line.mul(1.7)))
        .add(main.mul(glow))
        .mul(shown);
    material.opacityNode = max(inside.mul(0.85), line.mul(0.6)).mul(shown);
    const square = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, square, material, ['place', 'state', 'hot', 'main'], 192);
    layer.mesh.renderOrder = 7;
    return layer;
}

/** A sheet of brushed steel behind an edge as bright as can be, which wears away along its scratches. */
const createBrushedBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.42,
        material: createSheerMaterial(),
        paint({ along, v, behind, progress, seed }) {
            const depth = v.oneMinus();
            const age = behind.max(0).mul(0.75).add(progress.mul(0.85));
            const { color, scratches } = paintSteel(along, depth.mul(0.8), progress.mul(-7), seed);
            // Thinner towards the inside, and gone from there.
            const left = ramp(0, 0.4, age.oneMinus().sub(depth).add(scratches.mul(0.55)));
            const sheet = left.mul(ramp(1, 0.3, depth)).mul(ramp(1.1, 0.65, progress));
            const edge = ramp(0.93, 0.975, v)
                .mul(ramp(1, 0.988, v))
                .mul(ramp(1, 0.25, age));
            // The light that is on the blade itself as it passes.
            const tip = ramp(0.12, 0, behind).mul(v.max(0).pow(4));
            const hot = four('hot').xyz;
            return {
                color: color.add(hot.mul(edge.mul(1.5).add(tip.mul(0.8)))),
                opacity: max(sheet.mul(1.1).min(1), edge)
                    .mul(ramp(0, 0.012, behind))
                    .mul(ramp(1, 0.8, progress)),
            };
        },
    });

/** Scratches in the way of the blade, thin and pale, which catch the light as it passes. */
const layPhysicalTrace = (stage: Stage) =>
    createSweptFloor(stage, {
        ...{ lasts: 0.8, strays: 0.06 },
        paint({ flow, seed, noise, swept, part, fresh, aged, hot }) {
            // Bundles of them with bare floor between, each a little longer or shorter than the next.
            const lane = flow.y.mul(19).add(noise.x.mul(0.8)).add(noise.y.mul(0.5)).add(seed);
            const own = pick(floor(lane));
            const thin = ramp(0.22, 0.03, abs(fract(lane).sub(0.5)));
            const along = ramp(
                0.0,
                0.35,
                swept.x.add(noise.x.mul(0.6)).add(own.mul(0.45)).sub(0.22),
            );
            const scratch = thin.mul(along).mul(own.mul(own)).mul(part.mul(part));
            const left = aged.oneMinus().max(0);
            const sheen = ramp(-0.1, 0.4, swept.y.add(swept.z.mul(0.6))).mul(fresh);
            return {
                light: hot.mul(
                    scratch.mul(fresh.mul(0.7).add(0.07)).mul(left).add(sheen.mul(0.09)),
                ),
                floor: scratch.mul(left).mul(0.45).add(1),
            };
        },
    });
