import * as THREE from 'three/webgpu';
import {
    abs,
    atan,
    cos,
    floor,
    fract,
    max,
    mix,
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
import { createSlugs } from '../slugs.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import type { Look } from './elementLook.ts';
import type { GroundLook } from './groundLook.ts';
import { getLaid, getPointAlong, getPower, glance } from './elementLook.ts';

/** Dust and grit are of the ground, whatever hits it. */
const DUST = [0.5, 0.43, 0.36] as const;
const GRIT = 0x6f665c;

/** Nothing but weight and speed: a slug, a dead straight streak, smoke that hangs where it flew, and sparks that bounce. */
export function createKineticLook(stage: Stage, layDent: GroundLook['leave']): Look {
    const slugs = stage.layer(createSlugs(stage.scene));
    const layScratch = createScratches(stage);
    const cracks = stage.layer(createCracks(stage.scene));
    const blades = stage.layer(createSteelBlades(stage.scene));

    const kickUp = (
        x: number,
        y: number,
        [dx, up, dy]: readonly [number, number, number],
        size: number,
        height = size * 0.7,
    ) =>
        stage.particles.emit('smoke', {
            position: [x, height, y],
            velocity: [dx, up, dy],
            life: between(0.5, 1),
            size: size * between(0.75, 1.25),
            color: [...DUST, 0],
            drag: 3,
        });
    /** Falls and bounces, as only matter does. */
    const throwGrit = (
        position: readonly [number, number, number],
        velocity: readonly [number, number, number],
        delay = 0,
    ) =>
        stage.particles.emit('shards', {
            ...{ position, velocity, delay },
            life: between(0.45, 0.85),
            size: between(0.02, 0.045),
            color: rgb(GRIT, between(0.6, 1.1)),
            ...{ drag: 0.8, gravity: 22 },
        });

    const swept = {
        air: createSweptAir(stage, { fine: 7, torn: 0.9, sways: 0, much: 0.6, hot: 0.6 }),
        trace: layKineticTrace(stage),
    };

    return {
        swept,
        body({ theme }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { yaw, pitch, length, thick, shown } = flying;
                slugs.add(
                    [...getPointAlong(flying, length * 0.35), length * 0.42 * shown ** 0.5],
                    [yaw, pitch, thick * 0.5 * shown, getPower(flying)],
                    hot,
                    main,
                );
            };
        },
        bright: 0.5,
        ground: { bright: 0.75, flicker: 0, leave: layDent },
        pull: 10,

        /** Air that can't get out of the way fast enough: a hard, short streak. */
        coating({ theme, size = 1 }) {
            const [hot, main] = [rgb(theme.hot, 1.4), rgb(theme.main, 1.1)];
            return (flying) => {
                const { length, thick, shown } = flying;
                stage.blurs.add(
                    [...getPointAlong(flying, -length), Math.min(0.07, thick * 0.6)],
                    [...getPointAlong(flying, length * 0.3), 0.75 * shown],
                    hot,
                    main,
                );
                stage.glows.add(
                    [...getPointAlong(flying, length * 0.4), 0.3 * size],
                    rgb(theme.main, 0.45 * getPower(flying) * shown),
                );
            };
        },

        trail({ theme, share, size = 1, ...way }) {
            const drawScratch = layScratch({
                hot: rgb(theme.hot),
                main: rgb(theme.main),
                ...way,
                size,
            });
            const smoke = createStream(38 * share * size);
            const sparks = createStream(38 * share * size);
            return (flying, seconds) => {
                drawScratch(getLaid(flying, -0.1));
                const [dx, dz] = [Math.cos(flying.yaw), Math.sin(flying.yaw)];
                for (let i = smoke(seconds); i > 0; i--) {
                    const [x, height, z] = getPointAlong(flying, -between(0, 1) * size);
                    const aside = between(-0.25, 0.25);
                    kickUp(
                        x,
                        z,
                        [dx * 0.8 - dz * aside, between(0.1, 0.35), dz * 0.8 + dx * aside],
                        0.14 * size,
                        height,
                    );
                }
                for (let i = sparks(seconds); i > 0; i--)
                    stage.particles.emit('sparks', {
                        position: getPointAlong(flying, -between(0, 0.6)),
                        velocity: [
                            dx * 4 + between(-1.4, 1.4),
                            between(-0.5, 2),
                            dz * 4 + between(-1.4, 1.4),
                        ],
                        life: between(0.4, 0.75),
                        size: between(0.014, 0.026),
                        color: rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(2.5, 5)),
                        ...{ drag: 0.7, gravity: 20, stretch: 0.025 },
                    });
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

        /** Sparks off a grindstone. */
        spark(theme, { position, velocity: [x, y, z], delay = 0 }) {
            stage.particles.emit('sparks', {
                ...{ position, delay, velocity: [x, y * 0.7, z] },
                life: between(0.35, 0.7),
                size: between(0.016, 0.032),
                color: rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(2, 4.5)),
                ...{ drag: 1, gravity: 22, stretch: 0.03 },
            });
            if (Math.random() < 0.12) throwGrit(position, [x * 0.5, y * 0.5, z * 0.5], delay);
        },

        /** Grit, a puff of dust, and a spark. */
        fleck(theme, { position, velocity: [x, y, z], life, size, delay = 0 }) {
            throwGrit(position, [x * 0.8, y * 0.7, z * 0.8], delay);
            if (Math.random() < 0.5)
                kickUp(
                    position[0],
                    position[2],
                    [x * 0.5, y * 0.12, z * 0.5],
                    size * 3.5,
                    position[1],
                );
            stage.particles.emit('sparks', {
                ...{ position, delay, velocity: [x, y * 0.8, z] },
                life: life * 0.7,
                size: size * 0.28,
                color: rgb(theme.hot, between(2, 4)),
                ...{ drag: 1, gravity: 22, stretch: 0.03 },
            });
        },

        /** Something heavy went through the ground: a crack of light, a wall of dust that runs outwards, and rubble. */
        blast(effect, { seed, share }) {
            const { theme, position, radius } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            stage.burst('sparks', Math.ceil(60 * radius * share), effect, {
                speed: [3 * radius, 8 * radius],
                up: [1, 5 * radius],
                color: () => rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(2.5, 5)),
                life: [0.45, 1],
                size: [0.02, 0.042],
                height: 0.4,
                ...{ drag: 0.9, gravity: 24, stretch: 0.03 },
            });
            for (let i = Math.ceil(20 * radius * share); i > 0; i--) {
                const angle = between(0, TAU);
                const fast = between(1.5, 4) * radius;
                throwGrit(
                    [position.x, 0.3, position.y],
                    [Math.cos(angle) * fast, between(2, 4.5) * radius, Math.sin(angle) * fast],
                );
            }
            const puffs = Math.ceil(22 * Math.sqrt(share));
            for (let i = 0; i < puffs; i++) {
                const angle = seed + (i / puffs) * TAU;
                const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
                const fast = between(2, 3) * radius;
                kickUp(
                    ...[position.x + dx * 0.4, position.y + dy * 0.4],
                    [dx * fast, between(0.2, 0.8), dy * fast],
                    0.45 * radius,
                );
            }
            return ({ position: { x, y }, progress }) =>
                cracks.add(
                    [x, 0.6, y, radius * 1.15],
                    [seed, progress, Math.min(1, 0.5 + share), 0],
                    ...[hot, main],
                );
        },

        /** A crack of light with hard points, dust that is pushed out flat, sparks and grit that bounce. */
        hit(effect, { share, seed, isBlow, size: large }) {
            const { theme, position, level, facing } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const size = (isBlow ? 0.95 : 0.75) * (0.7 + 0.3 * share) * large;
            // Back from the body rather than through it.
            const thrown = { position, facing: facing + Math.PI };
            stage.burst('sparks', Math.ceil(16 * share), thrown, {
                speed: [4, 12],
                up: [0.5, 5],
                color: () => rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(2.5, 5)),
                life: [0.35, 0.8],
                size: [0.018, 0.034],
                spread: 3.4,
                height: level,
                ...{ drag: 0.9, gravity: 24, stretch: 0.03 },
            });
            for (let i = Math.ceil((isBlow ? 6 : 4) * share); i > 0; i--) {
                const angle = glance(facing);
                const fast = between(2, 6);
                throwGrit(
                    [position.x, level, position.y],
                    [Math.cos(angle) * fast, between(1, 4), Math.sin(angle) * fast],
                );
            }
            const puffs = Math.ceil((isBlow ? 9 : 6) * share);
            for (let i = 0; i < puffs; i++) {
                const angle = seed + (i / puffs) * TAU;
                const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
                kickUp(
                    ...[position.x + dx * 0.3, position.y + dy * 0.3],
                    [dx * 2.8, between(0.1, 0.4), dy * 2.8],
                    0.3,
                );
            }
            return ({ position: { x, y }, level, progress }) =>
                cracks.add(
                    [x, level, y, size],
                    [seed, progress, 0.6 + 0.4 * share, 0],
                    ...[hot, main],
                );
        },
    };
}

/** Something random between 0 and 1 for a place. */
const pick = (at: THREE.Node<'vec2'>) =>
    fract(sin(at.x.mul(127.1).add(at.y.mul(311.7))).mul(4375.85));

/** A streak as if scratched into the air with a ruler: it never moves, and is worn away in hard pieces. */
const createScratches = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 0.42, uneven: 0.25, patches: 1.4, corners: 8, turns: false },
        half: ({ charged }) => charged.mul(0.02).add(0.075),
        drift: () => vec3(0, 0, 0),
        paint({ place, age, aged, seed, side }) {
            // Five lines next to each other, of which the middle one is the thickest.
            const lanes = side.mul(2.5).add(2.5);
            const lane = floor(lanes);
            const fromMiddle = abs(lane.sub(2));
            const inLane = abs(fract(lanes).sub(0.5)).mul(2);
            const own = pick(vec2(lane, floor(seed.mul(13))));
            const wide = mix(1, 0.5, fromMiddle.mul(0.5)).mul(ramp(1.1, 0.25, aged));
            const line = ramp(wide, wide.sub(0.22), inLane);
            // Dashes, each of its own length, which thin out to their ends and go one after the other.
            const along = place.mul(own.mul(1.6).add(1.7)).add(own.mul(7));
            const dash = pick(vec2(floor(along), lane));
            const inDash = abs(fract(along).sub(0.5)).mul(2);
            const lasts = mix(1, 0.62, fromMiddle.mul(0.5)).mul(dash.mul(0.65).add(0.4));
            const gone = ramp(lasts.mul(0.45), lasts, aged);
            const there = ramp(
                gone.oneMinus(),
                gone.oneMinus().sub(0.55),
                inDash.mul(gone.mul(0.9).add(0.1)),
            ).mul(gone.oneMinus());
            const heat = age.mul(-10).exp();
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const shown = line.mul(there).mul(mix(1, 0.55, fromMiddle.mul(0.5)));
            return {
                color: mix(main.mul(0.6), hot.mul(1.15), heat.mul(0.85).add(0.1)).mul(shown),
                opacity: shown.mul(0.75),
            };
        },
    });

/** Light that is torn apart in a moment. `place` is the middle and size. `state` is a seed, progress and strength. */
function createCracks(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, state.x);
    const point = uv().mul(2).sub(1);
    const away = point.length();
    const progress = state.y;
    // Seventeen points, each of its own length, most of them short.
    const turned = atan(point.y, point.x).div(TAU).add(0.5).mul(17);
    const wild = pick(vec2(floor(turned), floor(state.x.mul(9))));
    const reach = wild.mul(wild).mul(0.72).add(0.22);
    const aside = abs(fract(turned).sub(0.5)).mul(2);
    // They leave the middle, so that it is a push rather than a glow, and thin out to both of their ends.
    const out = progress.oneMinus().max(0).pow(5).oneMinus();
    const along = away.div(reach.mul(out.mul(0.75).add(0.25)).max(0.01));
    const inner = ramp(0, 0.45, progress);
    const length = ramp(inner.sub(0.15), inner.add(0.3), along).mul(ramp(1, 0.45, along));
    const thin = aside.div(along.oneMinus().max(0).mul(0.42).add(0.08));
    const spike = thin
        .mul(thin)
        .mul(-2.5)
        .exp()
        .mul(length)
        .mul(ramp(0.65, 0.15, progress));
    const core = ramp(0.5, 0, away)
        .max(0)
        .pow(2.5)
        .mul(ramp(0.22, 0, progress));
    // A front of air ahead of them.
    const front = away.sub(out.mul(0.85)).div(0.07);
    const ring = front
        .mul(front)
        .negate()
        .exp()
        .mul(ramp(0.55, 0.05, progress))
        .mul(0.22);
    const shown = spike
        .add(core)
        .add(ring)
        .mul(ramp(1, 0.85, away))
        .mul(state.z);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    material.colorNode = mix(main, hot.mul(1.5), ramp(0.6, 0.1, away)).mul(shown);
    material.opacityNode = shown.mul(0.4).clamp(0, 1);
    const square = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, square, material, ['place', 'state', 'hot', 'main'], 128);
    layer.mesh.renderOrder = 7;
    return layer;
}

/** A sheet of steel seen too short: hard lines in the way of the swing, which break into dashes. */
const createSteelBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.36,
        material: createSheerMaterial(),
        paint({ along, v, behind, progress, seed }) {
            const depth = v.oneMinus();
            const lanes = depth.mul(11);
            const lane = floor(lanes);
            const own = pick(vec2(lane, floor(seed.mul(13))));
            const age = behind.max(0).mul(0.8).add(progress.mul(0.8));
            const inLane = abs(fract(lanes).sub(0.5)).mul(2);
            const line = ramp(1, 0.75, inLane.add(depth.mul(0.45)).add(age.mul(0.4)));
            const dash = pick(vec2(floor(along.mul(own.mul(1.4).add(1.4)).add(own.mul(5))), lane));
            const lasts = dash.mul(0.5).add(0.45).sub(depth.mul(0.45));
            const there = ramp(lasts, lasts.sub(0.04), age);
            const grain = mx_noise_float(vec3(along.mul(0.46), depth.mul(30), seed))
                .mul(0.35)
                .add(0.75);
            const rim = ramp(0.93, 0.95, v)
                .mul(ramp(1, 0.99, v))
                .mul(ramp(0.75, 0.4, progress));
            const sheet = line
                .mul(there)
                .mul(grain)
                .mul(ramp(1, 0.35, depth));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            return {
                color: mix(
                    main.mul(0.75),
                    hot.mul(1.25),
                    max(rim, cos(age.mul(3)).max(0).mul(0.4)),
                ),
                opacity: max(rim, sheet.mul(0.8)).mul(ramp(0, 0.01, behind)),
            };
        },
    });

/** Dust that was swept aside, in short, hard strokes, and what is bare between them. */
const layKineticTrace = (stage: Stage) =>
    createSweptFloor(stage, {
        ...{ lasts: 0.9, strays: 0.1 },
        paint({ swept, noise, aged, fresh, main }) {
            const strokes = ramp(-0.05, 0.3, swept.y.add(swept.z.mul(0.7)).add(noise.w.mul(0.25)));
            const left = aged.oneMinus().max(0);
            return {
                light: main.mul(strokes.mul(fresh).mul(0.35)),
                floor: strokes.mul(0.42).sub(0.2).mul(left).add(1),
            };
        },
    });
