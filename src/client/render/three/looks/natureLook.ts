import * as THREE from 'three/webgpu';
import { abs, cos, floor, fract, max, mix, mx_noise_float, sin, vec2, vec3 } from 'three/tsl';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createSweptAir } from '../sweptAir.ts';
import { createSweptFloor } from '../sweptFloor.ts';
import { createSheerMaterial, four, rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, easeOut } from '../stage.ts';
import { paintStem, pick } from '../tendrils.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import type { Look } from './elementLook.ts';
import { createLightBody, getLaid, getPointAlong, getPower } from './elementLook.ts';
import { createVineLashes } from './vineLashes.ts';

type Point = readonly [number, number, number];

/** Grows: a bramble that sprouts thorns where the shot has been, and leaves that unfold, let go and flutter down. */
export function createNatureLook(stage: Stage): Look {
    const layVine = createVineTrails(stage);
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

    const lashes = createVineLashes(stage, (theme, at, delay) =>
        shed(theme, at, { away: 0.15, size: 0.11, delay }),
    );

    const swept = {
        air: createSweptAir(stage, { fine: 6, torn: 0.5, sways: 0.2, much: 0.65, hot: 0.4 }),
        trace: layNatureTrace(stage),
    };

    return {
        swept,
        ground: 'untouched',
        body: createLightBody(stage, { bright: 1.1, wide: 0.8, sharp: 1 }),
        bright: 0.6,
        pull: 6,

        /** A tendril that is wound around it. */
        coating({ theme, seed, size = 1 }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, thick, shown } = flying;
                stage.tendrils.add(
                    [...getPointAlong(flying, -length * 0.75), seed],
                    [...getPointAlong(flying, length * 0.35), 0.075 * size],
                    [1, shown, thick * 0.5 + 0.035 * size, 0],
                    hot,
                    main,
                );
                stage.glows.add(
                    [...getPointAlong(flying, length * 0.2), 0.32 * size],
                    rgb(theme.main, 0.3 * getPower(flying) * shown),
                );
            };
        },

        trail({ theme, share, size = 1, ...way }) {
            const drawVine = layVine({ hot: rgb(theme.hot), main: rgb(theme.main), ...way, size });
            const leaves = createStream(95 * share * size);
            return (flying, seconds) => {
                drawVine(getLaid(flying, 0.1));
                for (let i = leaves(seconds); i > 0; i--)
                    shed(theme, getPointAlong(flying, -between(0.1, 0.8) * size), {
                        // Smaller ones, but still leaves.
                        ...{ away: 0.12 * size, size: 0.05 + 0.05 * size },
                        delay: between(0.01, 0.16),
                    });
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
                    ...[hot, main],
                );
        },

        lash: lashes.lash,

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
                    stage.tendrils.add(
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

        /** Brambles that lash out of whoever is hit, and wither. A weapon also cracks a vine down on them, which coils around them. */
        hit(effect, { share, seed, isBlow, size: large, melee }) {
            const { theme, facing } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const size = (isBlow ? 1 : 0.8) * (0.6 + 0.4 * share) * large;
            const count = Math.max(3, Math.round((isBlow ? 6 : 5) * share));
            const shoots = Array.from({ length: count }, (_, i) => ({
                angle: facing + (i / count) * Math.PI * 2 + between(-0.4, 0.4),
                reach: between(0.6, 1) * size,
                up: between(-0.1, 0.75) * size,
                arch: between(0.15, 0.4) * size,
            }));
            const { x: atX, y: atY } = effect.position;
            for (let i = Math.ceil(9 * share); i > 0; i--)
                shed(theme, [atX, effect.level + 0.1, atY], {
                    ...{ away: 0.55, size: 0.12 },
                    delay: between(0, 0.12),
                });
            const drawVine = melee && lashes.crack(effect, { seed, isHeavy: melee === 'heavy' });
            return (now) => {
                const { position, level, progress } = now;
                const { x, y } = position;
                drawVine?.(now);
                const grown = easeOut(Math.min(1, progress * 3.2));
                const left = Math.min(1, (1 - progress) * 2.2);
                for (const [i, { angle, reach, up, arch }] of shoots.entries()) {
                    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
                    stage.tendrils.add(
                        [x + dx * 0.05, level, y + dz * 0.05, seed + i * 3],
                        [x + dx * reach, level + up, y + dz * reach, 0.085],
                        [grown, left, 0.02, arch],
                        ...[hot, main],
                    );
                }
                stage.glows.add(
                    [x, level, y, 0.7 * size],
                    rgb(theme.main, 0.5 * share * (1 - progress) ** 2),
                );
            };
        },
    };
}

/** A bramble left in the air: it is there as a shoot, puts out thorns, hangs through and withers in pieces. */
const createVineTrails = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 0.78, uneven: 0.45, patches: 2.2, corners: 90, turns: true },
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

/** A hedge that springs up behind the edge: thorns along it, and leaves that open one after the other and let go. */
const createBrambleBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.4,
        material: createSheerMaterial(),
        paint({ along, v, behind, progress, seed }) {
            const depth = v.oneMinus();
            const at = vec2(along, depth.mul(1.3));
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

/** Moss and small leaves that come up where it passed, and wither. */
const layNatureTrace = (stage: Stage) =>
    createSweptFloor(stage, {
        ...{ lasts: 1.5, strays: 0.3 },
        paint({ ground, seed, noise, swept, part, since, aged, hot, main }) {
            const grown = ramp(0, 0.28, since.sub(noise.x.add(0.4).mul(0.12)));
            const thick = swept.x
                .mul(0.6)
                .add(noise.y.mul(0.7))
                .add(noise.z.mul(0.5))
                .add(part.mul(0.3));
            const moss = ramp(-0.05, 0.5, thick.sub(aged.mul(0.4))).mul(grown);
            /** Leaves of one size, none of them where one would expect the next. */
            const strew = (often: number, offset: number) => {
                const cells = ground
                    .mul(often)
                    .add(seed)
                    .add(offset)
                    .add(vec2(noise.x, noise.y).mul(0.9));
                const row = floor(cells.y);
                const inRow = vec2(cells.x.add(pick(row.add(offset)).mul(9)), cells.y);
                const own = pick(floor(inRow.x).add(row.mul(17)).add(offset));
                const other = pick(own.mul(91).add(3));
                const at = fract(inRow).sub(0.5).sub(vec2(own, other).sub(0.5).mul(0.4));
                const [c, s] = [cos(own.mul(40)), sin(own.mul(40))];
                const [x, y] = [at.x.mul(c).add(at.y.mul(s)), at.y.mul(c).sub(at.x.mul(s))];
                const wide = max(x.add(0.3).mul(x.negate().add(0.3)), 0)
                    .mul(1.5)
                    .mul(grown);
                const isThere = ramp(0.6, 0.62, other).mul(ramp(-0.15, 0.1, thick));
                const cover = ramp(0.03, -0.02, abs(y).sub(wide))
                    .mul(isThere)
                    .mul(ramp(0.95, 0.75, aged.add(own.mul(0.25))));
                return { cover, lit: ramp(-0.08, 0.08, y).mul(0.4).add(own.mul(0.3)).add(0.25) };
            };
            const [large, small] = [strew(4.2, 0), strew(6.8, 31)];
            const leaves = max(large.cover, small.cover);
            const lit = mix(small.lit, large.lit, large.cover);
            return {
                light: main
                    .mul(moss.mul(0.1))
                    .add(mix(main, hot, 0.12).mul(leaves.mul(lit).mul(0.6))),
                floor: max(moss.mul(0.35), leaves.mul(0.7)).oneMinus(),
            };
        },
    });
