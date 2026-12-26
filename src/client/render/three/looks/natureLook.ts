import * as THREE from 'three/webgpu';
import { abs, cos, floor, fract, max, mix, mx_noise_float, sin, uv, vec2, vec3 } from 'three/tsl';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, createStream, easeOut } from '../stage.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import type { Look } from './elementLook.ts';
import { createLightBody, getLaid, getPointAlong, getPower } from './elementLook.ts';

type Value = THREE.Node<'float'>;
type Point = readonly [number, number, number];

/** Grows: a bramble that sprouts thorns where the shot has been, and leaves that unfold, let go and flutter down. */
export function createNatureLook(stage: Stage): Look {
    const layVine = createVineTrails(stage);
    const tendrils = stage.layer(createTendrils(stage.scene));
    const blades = stage.layer(createBrambleBlades(stage.scene));

    /** A leaf that sinks as slowly as leaves do. */
    const shed = (
        theme: Parameters<Look['spark']>[0],
        [x, y, z]: Point,
        { away = 0.12, size = 0.1, delay = 0 } = {},
    ) =>
        stage.particles.emit('leaves', {
            position: [
                x + between(-away, away),
                y + between(-away, away),
                z + between(-away, away),
            ],
            velocity: [between(-0.35, 0.35), between(-0.75, -0.3), between(-0.35, 0.35)],
            life: between(0.65, 1.15),
            size: size * between(0.7, 1.3),
            color: rgb(theme.main, between(0.55, 1)),
            swirl: 0.35,
            delay,
        });

    return {
        body: createLightBody(stage, { bright: 1.1, wide: 0.8, sharp: 1 }),
        bright: 0.6,

        /** A tendril that is wound around it. */
        coating({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, thick, shown } = flying;
                tendrils.add(
                    [...getPointAlong(flying, -length * 0.75), seed],
                    [...getPointAlong(flying, length * 0.35), 0.075],
                    [1, shown, thick * 0.5 + 0.035, 0],
                    hot,
                    main,
                );
                stage.glows.add(
                    [...getPointAlong(flying, length * 0.2), 0.32],
                    rgb(theme.main, 0.3 * getPower(flying) * shown),
                );
            };
        },

        trail({ theme, share, ...way }) {
            const drawVine = layVine({ hot: rgb(theme.hot), main: rgb(theme.main), ...way });
            const leaves = createStream(95 * share);
            return (flying, seconds) => {
                drawVine(getLaid(flying, 0.1));
                for (let i = leaves(seconds); i > 0; i--)
                    shed(theme, getPointAlong(flying, -between(0.1, 0.8)), {
                        delay: between(0.01, 0.16),
                    });
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ x, y, height, facing, radius, arc, turn, progress }) =>
                blades.add(
                    [x, height, y, facing],
                    [radius * 1.02, arc * 1.15, 0.5, 1],
                    [progress, seed, 1, turn],
                    ...[hot, main],
                );
        },

        /** Leaves that are swept along, instead of sparks. */
        spark(theme, { position, velocity, delay = 0 }) {
            if (Math.random() < 0.45) return;
            const [x, y, z] = velocity;
            stage.particles.emit('leaves', {
                ...{ position, delay },
                velocity: [x * 0.5, y * 0.2 - 0.3, z * 0.5],
                life: between(0.5, 0.95),
                size: between(0.055, 0.11),
                color: rgb(theme.main, between(0.55, 1)),
                ...{ drag: 2.2, swirl: 0.4 },
            });
        },

        /** Leaves that are blown away and then sink, and a little pollen. */
        fleck(theme, { position, velocity, life, size, delay = 0 }) {
            const [x, y, z] = velocity;
            for (let i = 0; i < 2; i++)
                stage.particles.emit('leaves', {
                    ...{ position, delay },
                    velocity: [
                        x * between(0.5, 1) + between(-1, 1),
                        y * between(0.3, 0.6),
                        z * between(0.5, 1) + between(-1, 1),
                    ],
                    life: life * between(0.8, 1.2),
                    size: size * between(0.9, 1.5),
                    color: rgb(theme.main, between(0.55, 1)),
                    ...{ drag: 2.4, swirl: 0.5 },
                });
            stage.particles.emit('sparks', {
                ...{ position, delay },
                velocity: [x * 0.3, y * 0.3, z * 0.3],
                life: life * 0.9,
                size: size * 0.2,
                color: rgb(theme.hot, between(1, 2)),
                ...{ drag: 2, gravity: -0.2, swirl: 0.6 },
            });
        },

        /** Brambles that burst out of the ground all around, and wither, in a flurry of leaves. */
        blast({ theme, position, radius }, { seed, share }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const { x, y } = position;
            const count = Math.ceil(12 * Math.sqrt(share));
            const shoots = Array.from({ length: count }, (_, i) => {
                const angle = seed + (i / count) * Math.PI * 2 + between(-0.25, 0.25);
                const reach = radius * between(0.65, 1.05);
                return {
                    from: [x + Math.cos(angle) * 0.2, 0.15, y + Math.sin(angle) * 0.2] as const,
                    to: [
                        x + Math.cos(angle) * reach,
                        between(0.05, 0.5) * radius,
                        y + Math.sin(angle) * reach,
                    ] as const,
                    arch: between(0.2, 0.6) * radius,
                    begins: between(0, 0.12),
                };
            });
            for (let i = Math.ceil(34 * radius * share); i > 0; i--) {
                const angle = between(0, Math.PI * 2);
                const fast = between(1, 4.5) * radius;
                stage.particles.emit('leaves', {
                    position: [x, 0.5, y],
                    velocity: [
                        Math.cos(angle) * fast,
                        between(0.5, 3) * radius,
                        Math.sin(angle) * fast,
                    ],
                    life: between(0.7, 1.5),
                    size: between(0.09, 0.19),
                    color: rgb(theme.main, between(0.5, 1)),
                    ...{ drag: 2.6, gravity: 1.6, swirl: 0.6 },
                });
            }
            return ({ progress }) => {
                for (const [i, { from, to, arch, begins }] of shoots.entries()) {
                    const own = Math.max(0, progress - begins);
                    tendrils.add(
                        [...from, seed + i * 3],
                        [...to, 0.11],
                        [
                            easeOut(Math.min(1, own * 3)),
                            Math.min(1, (1 - progress) * 2.4),
                            0.04,
                            arch,
                        ],
                        ...[hot, main],
                    );
                }
            };
        },

        /** Brambles that lash out of whoever is hit, and wither. */
        hit(effect, { share, seed, isBlow }) {
            const { theme, facing } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const size = (isBlow ? 1 : 0.8) * (0.6 + 0.4 * share);
            const count = Math.max(3, Math.round((isBlow ? 6 : 5) * share));
            const shoots = Array.from({ length: count }, (_, i) => ({
                angle: facing + (i / count) * Math.PI * 2 + between(-0.4, 0.4),
                reach: between(0.6, 1) * size,
                up: between(-0.1, 0.75) * size,
                arch: between(0.15, 0.4) * size,
            }));
            const { x: atX, y: atY } = effect.position;
            for (let i = Math.ceil(9 * share); i > 0; i--)
                shed(theme, [atX, CHEST + 0.25, atY], {
                    ...{ away: 0.55, size: 0.12 },
                    delay: between(0, 0.12),
                });
            return ({ position: { x, y }, progress }) => {
                const grown = easeOut(Math.min(1, progress * 3.2));
                const left = Math.min(1, (1 - progress) * 2.2);
                for (const [i, { angle, reach, up, arch }] of shoots.entries()) {
                    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
                    tendrils.add(
                        [x + dx * 0.15, CHEST, y + dz * 0.15, seed + i * 3],
                        [x + dx * reach, CHEST + up, y + dz * reach, 0.085],
                        [grown, left, 0.02, arch],
                        ...[hot, main],
                    );
                }
                stage.glows.add(
                    [x, CHEST, y, 0.7 * size],
                    rgb(theme.main, 0.5 * share * (1 - progress) ** 2),
                );
            };
        },
    };
}

/** Something random between 0 and 1 for a number. */
const pick = (at: Value) => fract(sin(at.mul(127.1)).mul(4375.85));

/**
 * A stem with thorns on both sides in turn, lit from above. `along` and `across` are in metres, `grown` is how far the
 * thorns are out, from 0 to 1, and `thick` half as thick as the stem is.
 */
function paintStem(along: Value, across: Value, seed: Value, grown: Value, thick: Value) {
    const cell = along.mul(8.5).add(across.mul(3));
    const index = floor(cell);
    const wild = pick(index.add(floor(seed.mul(9))));
    // One side, then the other.
    const side = fract(index.mul(0.5)).mul(4).sub(1);
    const toTip = across.mul(side);
    const height = wild.mul(0.03).add(0.032).mul(grown);
    // Broad where they come out of the stem, and leaning along it.
    const base = abs(fract(cell).sub(0.5)).mul(0.118);
    const thorn = ramp(0.004, -0.004, base.sub(height.sub(toTip).mul(0.42)))
        .mul(ramp(-0.004, 0.002, toTip))
        .mul(ramp(0.02, 0.2, grown));
    const stem = ramp(thick.add(0.004), thick.sub(0.003), abs(across));
    const lit = ramp(thick.negate(), thick, across).mul(0.7).add(0.25);
    const tip = ramp(0.45, 1, toTip.div(max(height, 0.001))).mul(thorn);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const bark = main.mul(vec3(0.42, 0.5, 0.4));
    return {
        color: mix(bark.mul(lit), hot, tip.mul(0.85)).add(main.mul(ramp(0.4, 1, lit)).mul(0.22)),
        cover: max(stem, thorn),
    };
}

/** A bramble left in the air: it is there as a shoot, puts out thorns, hangs through and withers in pieces. */
const createVineTrails = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 1, uneven: 0.45, patches: 2.2, corners: 90, turns: true },
        half: ({ strength }) => strength.mul(0.075),
        drift({ place, age, seed }) {
            const out = age.mul(-14).exp().oneMinus();
            const hangs = mx_noise_float(vec3(place.mul(0.8), seed, 7))
                .add(1)
                .mul(age.mul(age))
                .mul(0.3);
            const wound = place.mul(4.7).add(seed);
            const wide = out.mul(0.075);
            const aside = cos(wound).mul(wide);
            return vec3(aside, sin(wound.mul(1.13)).mul(wide).sub(hangs), aside.negate());
        },
        paint({ place, age, aged, charged, seed, across }) {
            const grown = ramp(0.02, 0.2, age).mul(charged.mul(0.35).add(1));
            const thick = charged
                .mul(0.004)
                .add(0.013)
                .mul(ramp(1.05, 0.55, aged));
            const { color, cover } = paintStem(place, across, seed, grown, thick);
            // It dries up from many places at once, each with a last glow at its edge.
            const dry = mx_noise_float(vec3(place.mul(9), across.mul(24), seed))
                .mul(0.5)
                .add(0.5);
            const gone = ramp(0.42, 1, aged).mul(1.15);
            const left = ramp(gone.sub(0.02), gone.add(0.06), dry);
            const rim = ramp(gone.add(0.2), gone.add(0.03), dry).mul(ramp(0.4, 0.55, aged));
            const fresh = age.mul(-9).exp();
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const shown = cover.mul(left);
            return {
                color: color
                    .add(main.mul(fresh.mul(1.3)))
                    .add(hot.mul(rim.mul(0.5)))
                    .mul(shown),
                opacity: shown.mul(0.95),
            };
        },
    });

/**
 * Tendrils that wind from one point to another. `from` is where one grows from and a seed, and `to` where it ends and
 * half as wide as it may be. `state` is how much of it has grown, how much is left of it, how far out it winds, and how
 * high it arches.
 */
function createTendrils(scene: THREE.Scene) {
    const [from, to, state] = [four('from'), four('to'), four('state')];
    const material = createSheerMaterial();
    const span = to.xyz.sub(from.xyz);
    const length = span.length();
    const sideways = vec3(span.z.negate(), 0, span.x).div(span.xz.length().max(0.001));
    material.vertexNode = createRibbon(
        (part) => {
            const at = part.mul(state.x);
            const wound = at.mul(length).mul(9).add(from.w);
            return from.xyz
                .add(span.mul(at))
                .add(sideways.mul(cos(wound).mul(state.z)))
                .add(vec3(0, sin(wound).mul(state.z), 0))
                .add(vec3(0, at.mul(at.oneMinus()).mul(4).mul(state.w), 0));
        },
        () => to.w,
    );
    const at = uv().x.mul(state.x);
    const across = uv().y.mul(2).sub(1).mul(to.w);
    // Thinner towards its tip, where the thorns are still small.
    const young = uv().x.oneMinus();
    const { color, cover } = paintStem(
        at.mul(length),
        across,
        from.w,
        ramp(0, 0.3, young),
        young.mul(0.011).add(0.003),
    );
    const dry = mx_noise_float(vec3(at.mul(length).mul(9), across.mul(24), from.w))
        .mul(0.5)
        .add(0.5);
    const gone = state.y.oneMinus().mul(1.15).sub(0.05);
    const shown = cover
        .mul(ramp(gone.sub(0.02), gone.add(0.06), dry))
        .mul(ramp(0, 0.06, state.y))
        .mul(ramp(0, 0.05, uv().x));
    material.colorNode = color.mul(1.25).mul(shown);
    material.opacityNode = shown.mul(0.95);
    const strip = new THREE.PlaneGeometry(1, 1, 28, 1);
    const names = ['from', 'to', 'state', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 384);
    layer.mesh.renderOrder = 5;
    return layer;
}

/** A hedge that springs up behind the edge: thorns along it, and leaves that open one after the other and let go. */
const createBrambleBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.4,
        material: createSheerMaterial(),
        paint({ u, v, behind, progress, seed }) {
            const depth = v.oneMinus();
            const at = vec2(u.mul(6.5), depth.mul(1.3));
            const age = behind.max(0).mul(0.8).add(progress.mul(0.9));
            const stem = paintStem(
                at.x,
                at.y
                    .sub(0.1)
                    .add(sin(at.x.mul(5).add(seed)).mul(0.03))
                    .negate(),
                seed,
                ramp(0.02, 0.2, age).mul(1.6),
                ramp(1.1, 0.4, age).mul(0.018),
            );
            // Leaves in rows, each turned another way.
            const cells = at.mul(vec2(4.6, 4.2)).add(vec2(floor(at.y.mul(4.2)).mul(0.5), 0));
            const wild = pick(floor(cells.x).add(floor(cells.y).mul(17)).add(floor(seed)));
            const angle = wild.mul(2.4).sub(0.5);
            const inside = fract(cells).sub(0.5);
            const [c, s] = [cos(angle), sin(angle)];
            const x = inside.x.mul(c).add(inside.y.mul(s));
            const y = inside.y.mul(c).sub(inside.x.mul(s));
            const opened = ramp(0.05, 0.3, age.sub(wild.mul(0.15)));
            const wide = max(x.add(0.42).mul(x.negate().add(0.42)), 0).mul(1.25);
            const leaf = ramp(0.03, -0.01, abs(y).sub(wide.mul(opened)))
                .mul(ramp(1.1, 0.75, age.add(wild.mul(0.35)).add(depth.mul(0.2))))
                .mul(ramp(1, 0.5, depth));
            const vein = ramp(0.03, 0.008, abs(y));
            const lit = ramp(-0.12, 0.12, y).mul(0.55).add(0.35);
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const green = main.mul(lit.add(wild.mul(0.25))).add(hot.mul(vein.mul(0.3)));
            const line = ramp(0.95, 0.975, v)
                .mul(ramp(1, 0.985, v))
                .mul(ramp(0.6, 0, age));
            const left = ramp(1, 0.7, progress);
            const cover = max(stem.cover, leaf).mul(left);
            return {
                color: mix(green, stem.color, stem.cover).add(hot.mul(line.mul(1.2))),
                opacity: max(cover, line).mul(ramp(0, 0.02, behind)),
            };
        },
    });
