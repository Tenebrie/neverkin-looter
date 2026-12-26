import * as THREE from 'three/webgpu';
import { abs, float, floor, fract, max, mix, select, sin, uv, vec3 } from 'three/tsl';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createGlowingMaterial, createLayer, four, rgb } from '../instances.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, createStream } from '../stage.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import type { Look } from './elementLook.ts';
import { createLightBody, getLaid, getPointAlong, getPower } from './elementLook.ts';

/** How often a second it leaps to another shape, and for how many leaps each of them is still seen. */
const JUMPS = 15;
const AFTERIMAGES = 3;

type Value = THREE.Node<'float'>;
type Point = readonly [number, number, number];

/** Crackles: draws a jagged path of light that glows on where it was, while arcs leap about its head. */
export function createStaticLook(stage: Stage): Look {
    const bolts = stage.layer(createForks(stage.scene));
    const blades = stage.layer(createCracklingBlades(stage.scene));
    const layPath = createBoltTrails(stage);
    /** The shapes that are seen now, by their number, and how much is left of each: all of it at first, then ever less. */
    const getAfterimages = (seed: number) => {
        const now = stage.clock * JUMPS + seed;
        return Array.from({ length: AFTERIMAGES }, (_, back) => ({
            jump: Math.floor(now) - back,
            left: (1 - ((now % 1) + back) / AFTERIMAGES) ** 2,
        }));
    };

    const crackle = (at: Point, theme: Parameters<Look['spark']>[0]) =>
        stage.particles.emit('sparks', {
            position: at,
            velocity: [between(-5, 5), between(-3, 5), between(-5, 5)],
            life: between(0.06, 0.16),
            size: between(0.016, 0.03),
            color: rgb(Math.random() < 0.6 ? theme.hot : theme.main, between(3, 6)),
            drag: 7,
            stretch: 0.05,
        });

    return {
        bright: 0.8,

        /** The light at the head of the bolt, which its path comes out of. */
        body: createLightBody(stage, { bright: 1.2, wide: 0.8 }),

        /** Small arcs that leap over it. Each is there at once and fades, as the next one leaps. */
        coating({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, thick } = flying;
                const shown = Math.min(1, thick / 0.09) * flying.shown;
                const power = getPower(flying);
                for (const { jump, left } of getAfterimages(seed)) {
                    // The same for as long as it is seen.
                    const random = (step: number) => {
                        const wild = Math.sin((jump + seed) * 12.9 + step * 37.7) * 43758.5;
                        return wild - Math.floor(wild);
                    };
                    const [x, y, z] = getPointAlong(flying, (random(0) - 0.9) * length);
                    const end = getPointAlong(flying, (random(1) * 0.5 + 0.1) * length);
                    const [up, aside] = [(random(2) - 0.4) * 0.4, (random(3) - 0.5) * 0.5];
                    bolts.add(
                        [
                            x - Math.sin(flying.yaw) * aside,
                            y + up,
                            z + Math.cos(flying.yaw) * aside,
                            jump,
                        ],
                        [...end, 0.036 * shown],
                        [(0.8 + 0.5 * power) * shown * left, 0.1, 0, 0],
                        ...[hot, main],
                    );
                }
                stage.glows.add(
                    [...getPointAlong(flying, length * 0.3), 0.5],
                    rgb(theme.main, 0.5 * power * flying.shown),
                );
            };
        },

        /** The path that it took, which stays where it was drawn, and a crackle now and then. */
        trail({ theme, share, ...way }) {
            const drawPath = layPath({ hot: rgb(theme.hot), main: rgb(theme.main), ...way });
            const crackles = createStream(26 * share);
            return (flying, seconds) => {
                drawPath(getLaid(flying, 0.3));
                for (let i = crackles(seconds); i > 0; i--)
                    crackle(getPointAlong(flying, -between(0, 0.8)), theme);
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ x, y, height, facing, radius, arc, turn, progress }) =>
                blades.add(
                    [x, height, y, facing],
                    [radius * 1.03, arc * 1.15, 0.5, 1],
                    [progress, seed, 1.7, turn],
                    ...[hot, main],
                );
        },

        /** Fast, thin and gone at once. */
        spark(theme, { position, velocity, delay = 0 }) {
            stage.particles.emit('sparks', {
                position,
                velocity: [velocity[0] * 1.3, velocity[1] * 1.3, velocity[2] * 1.3],
                life: between(0.06, 0.18),
                size: between(0.016, 0.032),
                color: rgb(Math.random() < 0.6 ? theme.hot : theme.main, between(3, 6)),
                drag: 6,
                stretch: 0.05,
                delay,
            });
        },

        blast: 'ball',

        /** A short arc that leaps along, and a crackle. */
        fleck(theme, { position, velocity, life, size, delay = 0 }) {
            const [x, y, z] = velocity;
            stage.particles.emit('arcs', {
                ...{ position, delay },
                velocity: [x * 0.8, y * 0.6, z * 0.8],
                life: life * between(0.25, 0.5),
                size: size * between(2, 3.4),
                color: rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(1.6, 2.8)),
                ...{ drag: 3, gravity: 0 },
            });
            if (Math.random() < 0.5) crackle(position, theme);
        },

        /** A few tiny forks that jump over whoever is hit. */
        hit({ theme, position, facing }, { share, seed, isBlow }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const count = Math.max(2, Math.round((isBlow ? 5 : 4) * share));
            const reach = isBlow ? 1.15 : 0.95;
            for (let i = Math.ceil(6 * share); i > 0; i--)
                crackle([position.x, CHEST, position.y], theme);
            return ({ position: { x, y }, progress }) => {
                const bright = 1 - progress ** 2;
                for (const { jump, left } of getAfterimages(seed))
                    for (let i = 0; i < count; i++) {
                        const wild = Math.sin(jump * 7.3 + i * 41.7 + seed) * 0.5;
                        const angle = facing + (i / count) * Math.PI * 2 + wild;
                        const up = Math.sin(i * 2.4 + jump * 1.9) * 0.5 + 0.15;
                        const far = reach * (0.75 + 0.25 * Math.sin(jump * 3.1 + i));
                        const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
                        bolts.add(
                            [x + dx * 0.35, CHEST, y + dz * 0.35, jump + i * 9.1],
                            [x + dx * far, CHEST + up * reach, y + dz * far, 0.055],
                            [1.6 * bright * left, 0.17, 0, 0],
                            ...[hot, main],
                        );
                    }
                stage.glows.add([x, CHEST, y, 0.7], rgb(theme.main, 0.8 * bright * share));
            };
        },
    };
}

/** Something random between 0 and 1 for a number. Neighbours have nothing in common. */
const random = (value: THREE.Node<'float'>) => fract(sin(value.mul(127.1)).mul(4375.85));

/** The corners of a jagged line, from -1 to 1, with straight pieces between them. */
export function jag(part: THREE.Node<'float'>, corners: number, seed: THREE.Node<'float'>) {
    const at = part.mul(corners);
    const corner = floor(at);
    const pick = (index: THREE.Node<'float'>) => random(index.add(seed)).mul(2).sub(1);
    return mix(pick(corner), pick(corner.add(1)), fract(at));
}

/** Metres between two corners of a path: the large ones, and the small ones between them. */
const [LARGE, SMALL] = [0.62, 0.17];

/**
 * The path of a bolt: one zigzag from end to end, which never changes once it is there. Every spot of it cools by its own
 * age, from white over its colour to nothing. The corners are drawn on a straight band, so that they stay sharp.
 */
const createBoltTrails = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 0.62, uneven: 0.3, patches: 0.9, corners: 1, turns: false },
        half: () => float(0.42),
        drift: () => vec3(0, 0, 0),
        paint({ place, age, aged, strength, charged, seed, side, across }) {
            const corner = floor(seed.mul(31));
            const jagged = (at: Value, offset: number) => {
                const index = floor(at);
                const pick = (one: Value) => random(one.add(corner).add(offset)).mul(2).sub(1);
                const [here, next] = [pick(index), pick(index.add(1))];
                return { at: mix(here, next, fract(at)), slope: next.sub(here) };
            };
            const large = jagged(place.div(LARGE), 0);
            const small = jagged(place.div(SMALL), 71);
            const [wide, fine] = [0.15, 0.045];
            const path = large.at.mul(wide).add(small.at.mul(fine));
            // As far as it is across, not as far as it is along the band, so that it is equally thick all the way.
            const slope = large.slope.mul(wide / LARGE).add(small.slope.mul(fine / SMALL));
            const lean = slope.mul(slope).add(1).sqrt();
            const away = abs(across.sub(path)).div(lean);

            // From some of the large corners, another way was tried, and given up.
            const index = floor(place.div(LARGE));
            const tried = fract(place.div(LARGE));
            const chance = random(index.add(corner).add(133));
            const to = select(chance.greaterThan(0.5), float(1), float(-1));
            const off = across
                .sub(path)
                .sub(to.mul(tried).mul(0.24))
                .sub(small.at.mul(tried).mul(0.03));
            const isTried = ramp(0.45, 0.6, abs(chance.sub(0.5)).mul(2));
            const fork = isTried.mul(ramp(1, 0.25, tried)).mul(ramp(0, 0.05, tried));

            const heat = aged.oneMinus().max(0);
            const thick = heat.mul(0.017).add(0.007).add(charged.mul(0.008));
            const line = (far: Value, much: Value | number) => {
                const near = far.div(thick.mul(much));
                return near.mul(near).negate().exp();
            };
            const core = max(line(away, 1), line(abs(off).div(1.1), 0.6).mul(fork).mul(0.75));
            // Wide at first, and drawn in to the line as it cools.
            const glow = away
                .mul(mix(26, 11, heat.mul(heat)))
                .negate()
                .exp();
            const fresh = age.mul(-8).exp();
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const left = heat
                .max(0)
                .pow(1.4)
                .mul(strength)
                .mul(ramp(1, 0.6, abs(side)));
            // White, then its colour, which deepens as it goes.
            const white = ramp(0.5, 0.95, heat);
            const yellow = main.mul(main).mul(1.25);
            return {
                color: mix(yellow, hot.mul(1.5), white)
                    .mul(core.mul(fresh.mul(0.8).add(1)))
                    .add(main.mul(glow.mul(fresh.mul(0.5).add(0.2))))
                    .mul(left),
                opacity: core.mul(0.35).mul(left),
            };
        },
    });

/**
 * Jagged bolts between two points. `from` is a point and a seed for the shape. `to` is a point and half the
 * width. `state` is the brightness and how far it strays.
 */
function createForks(scene: THREE.Scene) {
    const [from, to, state] = [four('from'), four('to'), four('state')];
    const material = createGlowingMaterial();
    const span = to.xyz.sub(from.xyz);
    material.vertexNode = createRibbon(
        (part) => {
            // It begins and ends where it should.
            const loose = ramp(0, 0.12, part)
                .mul(ramp(1, 0.88, part))
                .mul(state.y);
            const stray = (offset: number) => jag(part, 8, from.w.add(offset)).mul(loose);
            return from.xyz.add(span.mul(part)).add(vec3(stray(0), stray(11), stray(23)));
        },
        (part) => to.w.mul(ramp(1.05, 0.6, part).mul(0.7).add(0.3)),
    );
    const v = abs(uv().y.mul(2).sub(1));
    const core = ramp(0.26, 0.12, v);
    material.colorNode = mix(four('main').xyz, four('hot').xyz.mul(1.15), core);
    material.opacityNode = ramp(1, 0, v).max(0).pow(1.6).mul(0.75).add(core).mul(state.x);
    // One piece for each half of a straight line, so that the corners stay sharp.
    const strip = new THREE.PlaneGeometry(1, 1, 16, 1);
    const names = ['from', 'to', 'state', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 768);
    layer.mesh.renderOrder = 6;
    return layer;
}

/** Jagged lines that leap about behind the edge, each fading as the next is there. */
const createCracklingBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.34,
        material: createGlowingMaterial(),
        paint({ u, v, behind, swept, progress, seed }) {
            const time = progress.mul(5);
            const line = (
                jump: Value,
                middle: number,
                stray: number,
                corners: number,
                offset: number,
                width: number,
            ) => {
                const away = abs(v.sub(jag(u, corners, jump.add(offset)).mul(stray).add(middle)));
                const glow = ramp(width * 7, 0, away)
                    .max(0)
                    .pow(2)
                    .mul(0.28);
                return { core: ramp(width, width * 0.2, away), glow };
            };
            // The shape of now, and the last one, which fades as this one does.
            const shapes = [0, 1].map((back) => {
                const jump = floor(time)
                    .sub(back)
                    .mul(13)
                    .add(floor(seed.mul(10)));
                const one = line(jump, 0.82, 0.15, 17, 0, 0.05);
                const other = line(jump, 0.55, 0.36, 12, 40, 0.032);
                const fades = fract(time).add(back).div(2).oneMinus().max(0).pow(1.5);
                return {
                    core: max(one.core, other.core.mul(0.8)).mul(fades),
                    glow: one.glow.add(other.glow).mul(fades),
                };
            });
            const [now, last] = [shapes[0]!, shapes[1]!];
            const core = max(now.core, last.core);
            const glow = max(now.glow, last.glow);
            const left = swept
                .max(0)
                .pow(0.55)
                .mul(ramp(1, 0.55, progress))
                .mul(ramp(0, 0.03, behind));
            return {
                color: mix(four('main').xyz, four('hot').xyz.mul(1.5), core),
                opacity: core.add(glow).mul(left),
            };
        },
    });
