import * as THREE from 'three/webgpu';
import { abs, cos, exp, float, floor, fract, max, min, mix, sin, uv, vec2, vec3 } from 'three/tsl';
import { createBillboard } from '../billboard.ts';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createSweptAir } from '../sweptAir.ts';
import { createSweptFloor } from '../sweptFloor.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, easeOut } from '../stage.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import type { Look } from './elementLook.ts';
import { getLaid, getPointAlong, getPower } from './elementLook.ts';

type Value = THREE.Node<'float'>;

/** Nurses: a warm thread that gathers into round drops where it was, which float up and open softly. */
export function createLifeLook(stage: Stage): Look {
    const layDrops = createDropTrails(stage);
    const drops = stage.layer(createDrops(stage.scene));
    const blades = stage.layer(createDewyBlades(stage.scene));

    const letFloat = (
        theme: Parameters<Look['spark']>[0],
        position: readonly [number, number, number],
        [x, y, z]: readonly [number, number, number],
        { size = 0.05, life = 1, delay = 0 } = {},
    ) =>
        stage.particles.emit('dew', {
            ...{ position, delay, velocity: [x, y, z] },
            life: life * between(0.7, 1.15),
            size: size * between(0.6, 1.3),
            color: rgb(Math.random() < 0.8 ? theme.hot : theme.main, between(0.75, 1)),
            ...{ drag: 2.6, gravity: -0.7, swirl: 0.25 },
        });

    const swept = {
        air: createSweptAir(stage, { fine: 5, torn: 0.2, sways: 0.18, much: 0.5, hot: 0.6 }),
        trace: layLifeTrace(stage),
    };

    return {
        swept,
        ground: 'untouched',
        /** One large drop, which trembles. */
        body({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, thick, shown } = flying;
                const power = getPower(flying);
                const size = Math.min(1, thick / 0.09) * (0.1 + 0.025 * power) * shown ** 0.5;
                const at = getPointAlong(flying, length * 0.3);
                drops.add([...at, size], [seed + stage.clock * 9, shown, 0.14, 0], hot, main);
            };
        },
        bright: 0.4,
        pull: -2.5,

        /** Warmth. */
        coating:
            ({ theme, size = 1 }) =>
            (flying) =>
                stage.glows.add(
                    [...getPointAlong(flying, flying.length * 0.3), 0.5 * size],
                    rgb(theme.hot, 0.5 * getPower(flying) * flying.shown),
                ),

        trail({ theme, share, size = 1, ...way }) {
            const drawDrops = layDrops({
                hot: rgb(theme.hot),
                main: rgb(theme.main),
                ...way,
                size,
            });
            const floating = createStream(20 * share * size);
            return (flying, seconds) => {
                drawDrops(getLaid(flying, flying.length * 0.3));
                for (let i = floating(seconds); i > 0; i--)
                    letFloat(
                        theme,
                        getPointAlong(flying, -between(0.1, 1) * size),
                        [between(-0.6, 0.6), between(-0.2, 0.7), between(-0.6, 0.6)],
                        { size: 0.028 * size ** 0.5, life: 0.9 },
                    );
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

        /** Splashes that slow down, and float. */
        spark(theme, { position, velocity: [x, y, z], delay = 0 }) {
            if (Math.random() < 0.5) return;
            letFloat(theme, position, [x * 0.45, y * 0.35, z * 0.45], {
                ...{ size: 0.035, life: 0.8, delay },
            });
        },

        fleck(theme, { position, velocity: [x, y, z], life, size, delay = 0 }) {
            for (let i = 0; i < 2; i++)
                letFloat(
                    theme,
                    position,
                    [
                        x * 0.6 + between(-0.8, 0.8),
                        y * 0.35 + between(-0.4, 0.4),
                        z * 0.6 + between(-0.8, 0.8),
                    ],
                    { size: size * 0.65, life: life * 1.1, delay },
                );
        },

        /** Rain that falls upwards: drops well up all over the place, large and small, in a light that swells. */
        blast({ theme, position: { x, y }, radius }, { seed, share }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const much = Math.sqrt(share);
            for (let i = Math.ceil(28 * radius * share); i > 0; i--) {
                const angle = between(0, Math.PI * 2);
                const out = Math.sqrt(Math.random()) * radius * 0.85;
                letFloat(
                    theme,
                    [x + Math.cos(angle) * out, 0.1, y + Math.sin(angle) * out],
                    [Math.cos(angle) * 0.5, between(1, 3.2), Math.sin(angle) * 0.5],
                    { size: 0.06, life: 1.2, delay: (out / radius) * 0.2 },
                );
            }
            const welling = Array.from({ length: Math.ceil(9 * much) }, (_, i) => ({
                angle: seed + i * 2.4,
                out: Math.sqrt((i + 0.5) / 9) * radius * 0.8,
                begins: between(0, 0.3),
                size: between(0.08, 0.15),
                up: between(0.7, 1.6),
            }));
            return ({ progress }) => {
                for (const [i, { angle, out, begins, size, up }] of welling.entries()) {
                    const own = (progress - begins) / (1 - begins);
                    if (own <= 0) continue;
                    const shown = Math.min(1, own * 5) * Math.min(1, (1 - own) * 3);
                    drops.add(
                        [
                            x + Math.cos(angle) * out,
                            0.1 + up * easeOut(own),
                            y + Math.sin(angle) * out,
                            size * (0.4 + 0.6 * shown),
                        ],
                        [seed + i * 2 + stage.clock * 5, shown, 0.1, 0],
                        ...[hot, main],
                    );
                }
                const swell = Math.sin(Math.PI * Math.min(1, progress) ** 0.7);
                stage.glows.add([x, 1.2, y, radius * 0.85], rgb(theme.hot, 0.45 * swell * much));
            };
        },

        /** Nothing bursts: drops gather around them and sink in, and a warm light swells and goes. */
        hit({ theme }, { share, seed, isBlow, size: large }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const count = Math.max(3, Math.round((isBlow ? 8 : 6) * share));
            const size = (isBlow ? 1.1 : 0.95) * large;
            const gathering = Array.from({ length: count }, (_, i) => ({
                angle: seed + (i / count) * Math.PI * 2,
                height: between(0.1, 0.9),
                far: between(0.75, 1) * size,
                begins: between(0, 0.25),
                wide: between(0.05, 0.085),
            }));
            return ({ position: { x, y }, level, progress }) => {
                for (const [i, { angle, height, far, begins, wide }] of gathering.entries()) {
                    const own = Math.min(1, Math.max(0, (progress - begins) / 0.72));
                    const closer = own * own * (3 - 2 * own);
                    const turned = angle + closer * 1.7;
                    const out = far * (1 - closer) + 0.12;
                    const shown = Math.min(1, own * 6) * Math.min(1, (1 - own) * 5);
                    if (shown <= 0) continue;
                    drops.add(
                        [
                            x + Math.cos(turned) * out,
                            level + (height - 0.5) * large * (1 - closer),
                            y + Math.sin(turned) * out,
                            wide * (0.5 + 0.5 * shown),
                        ],
                        [seed + i * 2 + stage.clock * 5, shown, 0.08, 0],
                        ...[hot, main],
                    );
                }
                // Slowly in and slowly out, like a breath.
                const swell = Math.sin(Math.PI * Math.min(1, progress) ** 0.8) ** 1.5;
                stage.glows.add(
                    [x, level, y, size * (0.8 + 0.5 * easeOut(progress))],
                    rgb(theme.hot, 0.5 * swell * share),
                );
            };
        },
    };
}

/** Something random between 0 and 1 for a number. */
const pick = (at: Value) => fract(sin(at.mul(127.1)).mul(4375.85));

/**
 * A drop with light in it. `inside` is how deep in it is, in parts of its radius, below 0 outside. `at` is the place
 * in it, from -1 to 1. The light is
 * inside, low, and only a little of it is caught by the rim.
 */
export function paintDrop(
    at: THREE.Node<'vec2'>,
    inside: Value,
    hot: THREE.Node<'vec3'>,
    main: THREE.Node<'vec3'>,
) {
    const cover = ramp(-0.05, 0.22, inside);
    const rim = ramp(0.5, 0, inside).mul(cover);
    const heart = ramp(1.05, 0, at.sub(vec2(0.06, -0.3)).length());
    const glint = ramp(0.26, 0.05, at.sub(vec2(-0.3, 0.4)).length());
    return {
        color: mix(main, hot, 0.35)
            .mul(rim.mul(0.34))
            .add(hot.mul(heart.mul(heart).mul(1.15).add(glint.mul(0.9))))
            .mul(cover),
        opacity: cover.mul(heart.mul(0.3).add(0.16)),
    };
}

/** How long one drop of a trail is, with what is around it, in metres. */
const CELL = 0.3;

/**
 * A thread of something warm that can't stay a thread: it swells here and thins there, until it is a row of drops. They
 * float, and each opens into a ring of light at a moment of its own.
 */
const createDropTrails = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 1.1, uneven: 0, patches: 1, corners: 48, turns: false },
        half: ({ charged }) => charged.mul(0.02).add(0.2),
        drift: ({ place, age, seed }) => {
            const slow = sin(place.mul(1.7).add(seed)).mul(0.3).add(1);
            return vec3(0, age.mul(age).mul(slow).mul(0.22), 0);
        },
        paint({ place, age, charged, seed, side, across }) {
            const index = floor(place.div(CELL));
            const own = pick(index.add(floor(seed.mul(17))));
            const other = pick(index.add(floor(seed.mul(29))).add(0.37));
            const along = fract(place.div(CELL)).sub(0.5).mul(CELL).sub(other.sub(0.5).mul(0.04));
            const gathered = ramp(0.03, 0.24, age);
            // It overshoots, and trembles until it is round.
            const tremble = sin(age.mul(34).add(own.mul(6)))
                .mul(age.mul(-6).exp())
                .mul(gathered)
                .mul(0.28);
            const lasts = own.mul(0.42).add(0.52);
            const opens = ramp(lasts, lasts.add(0.16), age);
            // Mostly small ones, and a large one now and then.
            const radius = other
                .mul(other)
                .mul(0.06)
                .add(0.018)
                .add(charged.mul(0.012))
                .mul(opens.mul(0.35).add(1));
            const float = own
                .sub(0.5)
                .mul(ramp(0, 0.7, age))
                .mul(0.19);
            const at = vec2(along.div(tremble.add(1)), across.sub(float).mul(tremble.add(1)));
            const drop = at.length().sub(radius.mul(gathered));
            const thread = abs(across).sub(mix(0.03, -0.012, ramp(0, 0.2, age)));
            // Joined without a corner, as liquids do.
            const between = max(abs(drop.sub(thread)).div(0.035).oneMinus(), 0);
            const outside = min(drop, thread).sub(between.mul(between).mul(0.009));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const inside = outside.negate().div(radius);
            const { color, opacity } = paintDrop(at.div(radius), inside, hot, main);
            // Only its rim is left as it opens.
            const ring = ramp(0.42, 0, abs(drop.negate().div(radius).sub(0.06)))
                .mul(opens.oneMinus())
                .mul(ramp(0, 0.3, opens));
            const full = ramp(0.55, 0, opens);
            const fresh = age.mul(-9).exp();
            const shine = (away: Value, reach: number) =>
                exp(max(away, 0).mul(-reach))
                    .mul(ramp(1, 0.55, abs(side)))
                    .mul(full);
            return {
                color: color
                    .mul(full)
                    .add(hot.mul(ring.mul(0.5)))
                    .add(
                        // A wide light while it is new, and then only close to each drop.
                        hot.mul(
                            shine(outside, 26)
                                .mul(fresh.mul(0.5))
                                .add(shine(drop, 45).mul(0.12).mul(gathered)),
                        ),
                    ),
                opacity: opacity.mul(full),
            };
        },
    });

/** Single drops. `place` is the middle and radius. `state` is what it trembles by, how much is left of it, and how far it does. */
function createDrops(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, float(0), 0.1);
    const wobble = sin(state.x).mul(state.z);
    const point = uv().mul(2).sub(1).mul(1.25);
    const at = vec2(point.x.div(wobble.add(1)), point.y.mul(wobble.add(1)));
    const { color, opacity } = paintDrop(
        at,
        at.length().oneMinus(),
        four('hot').xyz,
        four('main').xyz,
    );
    material.colorNode = color.mul(state.y);
    material.opacityNode = opacity.mul(state.y).clamp(0, 1);
    const square = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, square, material, ['place', 'state', 'hot', 'main'], 384);
    layer.mesh.renderOrder = 7;
    return layer;
}

/** Something wet that is swung: a clear film with a thick rim, from whose inner side drops form and let go. */
const createDewyBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.42,
        material: createSheerMaterial(),
        paint({ along: metres, v, behind, progress, seed }) {
            const depth = v.oneMinus();
            const age = behind.max(0).mul(0.7).add(progress.mul(0.9));
            const cells = metres.mul(2.92);
            const own = pick(floor(cells).add(floor(seed.mul(17))));
            const along = fract(cells).sub(0.5);
            const film = ramp(1.05, 0.35, age).mul(0.2);
            // They hang on a neck at first, and then are on their own.
            const low = ramp(0.1, 0.95, age).mul(own.mul(0.42).add(0.22)).add(0.13);
            const radius = own
                .mul(0.045)
                .add(0.045)
                .mul(ramp(0.05, 0.3, age));
            const at = vec2(along.mul(0.34), depth.sub(low).negate());
            const drop = at.length().sub(radius);
            const neck = max(abs(at.x).sub(ramp(0.45, 0.05, age).mul(0.02)), depth.sub(low));
            const outside = min(min(depth.sub(film), drop), neck);
            const inside = outside.negate();
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const cover = ramp(-0.004, 0.012, inside);
            const rim = ramp(0.03, 0.002, inside).mul(cover);
            const glint = ramp(
                0.45,
                0.15,
                at.div(radius.max(0.001)).sub(vec2(-0.3, 0.35)).length(),
            );
            const edge = ramp(0.93, 0.975, v).mul(ramp(1, 0.99, v));
            const wave = cos(metres.mul(4).add(depth.mul(20)).add(seed))
                .mul(0.5)
                .add(0.5);
            const left = ramp(1, 0.62, progress.add(own.mul(0.14)));
            return {
                color: main
                    .mul(rim.mul(0.6).add(0.35))
                    .add(hot.mul(edge.mul(0.8).add(glint.mul(0.9)).add(wave.mul(0.18)))),
                opacity: cover
                    .mul(rim.mul(0.4).add(0.42))
                    .add(edge.mul(0.4))
                    .mul(left)
                    .mul(ramp(0, 0.02, behind)),
            };
        },
    });

/** A wet film that draws together into drops, and dries. */
const layLifeTrace = (stage: Stage) =>
    createSweptFloor(stage, {
        ...{ lasts: 1.2, strays: 0.25 },
        paint({ ground, seed, noise, swept, part, aged, fresh, hot, main }) {
            // Thick enough to see only here and there, and drying from its edges.
            const film = swept.x
                .mul(0.8)
                .add(noise.y.mul(0.5))
                .add(part.mul(0.4))
                .add(0.1)
                .sub(aged.mul(0.7));
            const wet = ramp(-0.2, 0.35, film);
            /** Drops of all sizes, each with a light on one side, which get smaller as they dry. */
            const drip = (often: number, offset: number) => {
                const cells = ground
                    .mul(often)
                    .add(seed)
                    .add(offset)
                    .add(vec2(noise.y, noise.x).mul(0.8));
                const own = pick(floor(cells.x).add(floor(cells.y).mul(17)).add(offset));
                const other = pick(own.mul(91).add(3));
                const at = fract(cells).sub(0.5).sub(vec2(own, other).sub(0.5).mul(0.5));
                const size = other.mul(other).mul(0.24).sub(aged.mul(0.05)).max(0.001);
                const away = at.length().div(size);
                const cover = ramp(1.05, 0.85, away)
                    .mul(ramp(0.02, 0.05, size))
                    .mul(ramp(-0.3, 0, film));
                const glint = ramp(0.4, 0.15, at.div(size).sub(vec2(-0.3, -0.35)).length());
                return {
                    cover,
                    light: ramp(0.55, 1, away).mul(0.35).add(0.12),
                    glint: glint.mul(cover),
                };
            };
            const [large, small] = [drip(3.4, 0), drip(7, 31)];
            const cover = max(large.cover, small.cover);
            const light = mix(small.light, large.light, large.cover).mul(cover);
            return {
                light: main
                    .mul(wet.mul(fresh.mul(0.2).add(0.05)).add(light))
                    .add(hot.mul(max(large.glint, small.glint).mul(0.7))),
                floor: wet.mul(0.2).add(cover.mul(0.25)).oneMinus(),
            };
        },
    });
