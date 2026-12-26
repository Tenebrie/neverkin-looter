import * as THREE from 'three/webgpu';
import { abs, floor, fract, max, mix, sin, uv, vec3 } from 'three/tsl';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createGlowingMaterial, createLayer, four, rgb } from '../instances.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST } from '../stage.ts';
import type { Flying, Look } from './elementLook.ts';
import { getPointAlong, getPower } from './elementLook.ts';

/** How often a second it jumps to another shape. In between it stands still. */
const JUMPS = 24;
/** Seconds that a piece of its way still glows, some longer than others. */
const AFTERGLOW = [0.14, 0.34] as const;

type Point = readonly [number, number, number];

/** Crackles: bolts that jump from shape to shape rather than glide, and leave where they were glowing. */
export function createStaticLook(stage: Stage): Look {
    const bolts = stage.layer(createForks(stage.scene));
    const blades = stage.layer(createCracklingBlades(stage.scene));
    const getJump = (seed: number) => Math.floor(stage.clock * JUMPS + seed);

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

        /** One bolt, which is only seen where it was at the last jump. */
        body({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            let [jump, last]: [number, Flying | undefined] = [-1, undefined];
            return (flying) => {
                if (jump !== getJump(seed)) [jump, last] = [getJump(seed), flying];
                if (!last) return;
                const power = getPower(last);
                bolts.add(
                    [...getPointAlong(last, -0.55), seed + (jump % 97) * 1.7],
                    [...getPointAlong(last, 0.75), 0.075 + 0.025 * power],
                    [(1.5 + 0.5 * power) * flying.shown, 0.17, 0, 0],
                    ...[hot, main],
                );
                stage.glows.add(
                    [...getPointAlong(last, 0.5), 0.5],
                    rgb(theme.main, 0.55 * power * flying.shown),
                );
            };
        },

        /** Small arcs that leap over it. */
        coating({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const jump = getJump(seed);
                const { length, thick } = flying;
                const shown = Math.min(1, thick / 0.09);
                const power = getPower(flying);
                for (let i = 0; i < 2; i++) {
                    // The same until the next jump, and then somewhere else.
                    const random = (step: number) => {
                        const wild =
                            Math.sin((jump + seed) * 12.9 + i * 78.2 + step * 37.7) * 43758.5;
                        return wild - Math.floor(wild);
                    };
                    const [x, y, z] = getPointAlong(flying, (random(0) - 0.75) * length);
                    const end = getPointAlong(flying, (random(1) * 0.6 + 0.1) * length);
                    const [up, aside] = [(random(2) - 0.3) * 0.42, (random(3) - 0.5) * 0.5];
                    bolts.add(
                        [
                            x - Math.sin(flying.yaw) * aside,
                            y + up,
                            z + Math.cos(flying.yaw) * aside,
                            jump + i * 5.3,
                        ],
                        [...end, 0.036 * shown],
                        [(1 + 0.6 * power) * shown * flying.shown, 0.12, 0, 0],
                        ...[hot, main],
                    );
                }
            };
        },

        /** The way it came, one piece for each jump, with a fork now and then. */
        trail({ theme, seed, share }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            let pieces: {
                from: Point;
                to: Point;
                fork: Point | undefined;
                born: number;
                life: number;
                strength: number;
            }[] = [];
            let [jump, end]: [number, Point | undefined] = [-1, undefined];
            return (flying) => {
                const now = getJump(seed);
                if (now !== jump && flying.isLaying) {
                    const to = getPointAlong(flying, -flying.length * 0.4);
                    if (end) {
                        const [x, y, z] = to;
                        const hasFork = Math.random() < 0.55 * share + 0.1;
                        const fork: Point = [
                            x + between(-0.45, 0.45),
                            y + between(-0.5, 0.35),
                            z + between(-0.45, 0.45),
                        ];
                        pieces.push({
                            from: end,
                            to,
                            fork: hasFork ? fork : undefined,
                            born: stage.clock,
                            life: between(...AFTERGLOW),
                            strength: flying.shown,
                        });
                        if (Math.random() < 1.4 * share) crackle(to, theme);
                    }
                    [jump, end] = [now, to];
                }
                pieces = pieces.filter(({ born, life }) => stage.clock - born < life);
                for (const { from, to, fork, born, life, strength } of pieces) {
                    const left = strength * (1 - (stage.clock - born) / life);
                    const shape = born * 31 + seed;
                    bolts.add(
                        [...from, shape],
                        [...to, 0.045 * left + 0.012],
                        [0.75 * left, 0.13, 0, 0],
                        hot,
                        main,
                    );
                    if (fork)
                        bolts.add(
                            [...from, shape + 3],
                            [...fork, 0.03 * left],
                            [0.6 * left, 0.1, 0, 0],
                            hot,
                            main,
                        );
                }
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
                const jump = getJump(seed);
                // It flickers rather than fades.
                const bright = (jump % 3 === 0 ? 0.55 : 1) * (1 - progress ** 2);
                for (let i = 0; i < count; i++) {
                    const wild = Math.sin(jump * 7.3 + i * 41.7 + seed) * 0.5;
                    const angle = facing + (i / count) * Math.PI * 2 + wild;
                    const up = Math.sin(i * 2.4 + jump * 1.9) * 0.5 + 0.15;
                    const far = reach * (0.75 + 0.25 * Math.sin(jump * 3.1 + i));
                    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
                    bolts.add(
                        [x + dx * 0.35, CHEST, y + dz * 0.35, jump + i * 9.1],
                        [x + dx * far, CHEST + up * reach, y + dz * far, 0.055],
                        [1.7 * bright, 0.17, 0, 0],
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
function jag(part: THREE.Node<'float'>, corners: number, seed: THREE.Node<'float'>) {
    const at = part.mul(corners);
    const corner = floor(at);
    const pick = (index: THREE.Node<'float'>) => random(index.add(seed)).mul(2).sub(1);
    return mix(pick(corner), pick(corner.add(1)), fract(at));
}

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

/** Jagged lines that jump about behind the edge. */
const createCracklingBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.34,
        material: createGlowingMaterial(),
        paint({ u, v, behind, swept, progress, seed }) {
            const jump = floor(progress.mul(7))
                .mul(13)
                .add(floor(seed.mul(10)));
            const line = (
                middle: number,
                stray: number,
                corners: number,
                offset: number,
                width: number,
            ) => {
                const away = abs(v.sub(jag(u, corners, jump.add(offset)).mul(stray).add(middle)));
                const glow = ramp(width * 6, 0, away)
                    .max(0)
                    .pow(2)
                    .mul(0.28);
                return { core: ramp(width, width * 0.4, away), glow };
            };
            const lines = [line(0.82, 0.15, 17, 0, 0.05), line(0.55, 0.36, 12, 40, 0.032)];
            const core = max(lines[0]!.core, lines[1]!.core.mul(0.8));
            const glow = lines[0]!.glow.add(lines[1]!.glow);
            // Pieces of it are missing, others in each shape.
            const isThere = ramp(0.16, 0.24, random(floor(u.mul(11)).add(jump)));
            const left = swept
                .max(0)
                .pow(0.55)
                .mul(ramp(1, 0.55, progress))
                .mul(ramp(0, 0.03, behind));
            return {
                color: mix(four('main').xyz, four('hot').xyz.mul(1.5), core),
                opacity: core.add(glow).mul(isThere.mul(0.85).add(0.15)).mul(left),
            };
        },
    });
