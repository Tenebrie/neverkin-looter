import * as THREE from 'three/webgpu';
import {
    abs,
    mix,
    mx_noise_float,
    normalView,
    positionGeometry,
    smoothstep,
    time,
    vec3,
} from 'three/tsl';
import type { Effect } from '../effects.ts';
import {
    createFour,
    createGlowingMaterial,
    createLayer,
    four,
    rgb,
    setFour,
    setRgb,
} from '../instances.ts';
import { followPresence } from '../markPresence.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';

// What shows how a special monster is special. Each one can be told apart at a glance, without
// marking the ground, because that is for what can hurt us.

/** Something is burning inside, and it beats faster than a heart should. */
export const createEmbers =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const follow = followPresence(stage);
        const embers = createStream(26);
        return (effect, seconds) => {
            const { position, radius, height = 1 } = effect;
            const { x, y } = position;
            const { shown } = follow(effect, seconds);
            const beat = Math.max(0, Math.sin(stage.clock * 7 + seed)) ** 3;
            stage.glows.add(
                [x, height * 0.6, y, radius * (1.5 + beat * 0.8)],
                rgb(theme.main, (0.4 + beat * 0.9) * shown),
            );
            // More of them with every beat.
            for (let i = embers(seconds * shown * (0.4 + beat * 1.6)); i > 0; i--) {
                const angle = Math.random() * TAU;
                stage.particles.emit('sparks', {
                    position: [
                        x + Math.cos(angle) * radius * 0.7,
                        height * between(0.4, 1),
                        y + Math.sin(angle) * radius * 0.7,
                    ],
                    velocity: [between(-0.6, 0.6), between(0.9, 2.2), between(-0.6, 0.6)],
                    life: between(0.5, 1.1),
                    size: between(0.018, 0.045),
                    color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.6, 3.6)),
                    ...{ swirl: 0.9, drag: 0.8 },
                });
            }
        };
    };

/** Steam that shoots out of the ears of someone very angry, in puffs, and hangs in the air behind them. */
export const createFumes =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const follow = followPresence(stage);
        const steam = createStream(60);
        const sparks = createStream(110);
        return (effect, seconds) => {
            const { position, radius, height = 1, facing } = effect;
            const { shown } = follow(effect, seconds);
            const puff = Math.max(0, Math.sin(stage.clock * 5.5 + seed)) ** 2;
            const blow = (fast: number) => {
                const side = Math.random() < 0.5 ? -1 : 1;
                const angle = facing + (side * Math.PI) / 2 + between(-0.3, 0.3);
                const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
                const out = radius * 0.55;
                return {
                    position: [
                        position.x + dx * out,
                        height * between(0.84, 0.94),
                        position.y + dz * out,
                    ] as const,
                    velocity: [dx * fast, fast * between(0.35, 0.7), dz * fast] as const,
                };
            };
            for (let i = steam(seconds * shown * puff); i > 0; i--)
                stage.particles.emit('smoke', {
                    ...blow(between(1, 2)),
                    life: between(0.6, 1.1),
                    size: between(0.15, 0.27) * (0.7 + radius * 0.6),
                    color: rgb(theme.main, 0.9, 0),
                    ...{ drag: 2.6, swirl: 0.3 },
                });
            for (let i = sparks(seconds * shown * puff); i > 0; i--)
                stage.particles.emit('sparks', {
                    ...blow(between(1.6, 3.4)),
                    life: between(0.3, 0.65),
                    size: between(0.018, 0.042),
                    color: rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(1.4, 3)),
                    ...{ drag: 3, stretch: 0.04, swirl: 0.6 },
                });
        };
    };

/** The parts of it that can't wait to be on their own: lights that pull away from it and are pulled back, each with a trail. */
export const createTwins =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const follow = followPresence(stage);
        const laid = createStream(210);
        return (effect, seconds) => {
            const { position, radius, height = 1 } = effect;
            const { shown } = follow(effect, seconds);
            /** Where one of them is, up to a frame ago, so that a trail has no gaps. */
            const find = (index: number, ago: number) => {
                const time = stage.clock - ago;
                const angle = time * 2.1 + seed + (index * TAU) / 3;
                const out = radius * (0.95 + 0.5 * Math.sin(time * 3.1 + seed + index * 1.3));
                const up = height * (0.55 + 0.25 * Math.sin(time * 1.7 + index * 2.4));
                return [
                    position.x + Math.cos(angle) * out,
                    up,
                    position.y + Math.sin(angle) * out,
                ] as const;
            };
            for (let index = 0; index < 3; index++) {
                const at = find(index, 0);
                stage.glows.add([...at, 0.2], rgb(theme.main, 0.8 * shown));
                stage.glows.add([...at, 0.07], rgb(theme.hot, 2 * shown));
            }
            for (let i = laid(seconds * shown); i > 0; i--)
                stage.particles.emit('sparks', {
                    position: find(Math.floor(Math.random() * 3), Math.random() * seconds),
                    velocity: [between(-0.12, 0.12), between(-0.1, 0.2), between(-0.12, 0.12)],
                    life: between(0.4, 0.95),
                    size: between(0.025, 0.06),
                    color: rgb(Math.random() < 0.25 ? theme.hot : theme.main, between(1.2, 3)),
                    swirl: 0.25,
                });
        };
    };

/** How many small flames a crown has, and how many of them stand higher than the rest. */
const CROWN = { flames: 54, points: 5 };

/** A crown of light, with points that flicker and lose sparks. Whoever wears it is the one to kill first. */
export const createHalo =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const follow = followPresence(stage);
        const sparks = createStream(16);
        const [place, shine] = [createFour(), createFour()];
        return (effect, seconds) => {
            const { position, radius, height = 1 } = effect;
            const { x, y } = position;
            const { shown } = follow(effect, seconds);
            const turn = stage.clock * 0.5 + seed;
            const out = 0.16 + radius * 0.5;
            const floats = height + 0.16 + 0.03 * Math.sin(stage.clock * 1.7 + seed);
            const pointAt = (angle: number) => Math.max(0, Math.cos(angle * CROWN.points)) ** 3;
            for (let i = 0; i < CROWN.flames; i++) {
                const angle = (i / CROWN.flames) * TAU;
                const flicker = 0.8 + 0.2 * Math.sin(stage.clock * 9 + i * 2.6);
                const [dx, dz] = [Math.cos(angle + turn), Math.sin(angle + turn)];
                const point = pointAt(angle);
                stage.glows.add(
                    setFour(place, x + dx * out, floats, y + dz * out, 0.1),
                    setRgb(shine, theme.main, 0.42 * flicker * shown),
                );
                if (point < 0.2) continue;
                const tall = 0.24 * point * flicker;
                const high = out + tall * 0.2;
                stage.glows.add(
                    setFour(place, x + dx * high, floats + tall, y + dz * high, 0.06),
                    setRgb(shine, theme.hot, 1.1 * point * shown),
                );
            }
            for (let i = sparks(seconds * shown); i > 0; i--) {
                const at = turn + Math.round(Math.random() * CROWN.points) * (TAU / CROWN.points);
                stage.particles.emit('sparks', {
                    position: [x + Math.cos(at) * out, floats + 0.18, y + Math.sin(at) * out],
                    velocity: [between(-0.1, 0.1), between(0.25, 0.7), between(-0.1, 0.1)],
                    life: between(0.5, 1),
                    size: between(0.012, 0.028),
                    color: rgb(theme.hot, between(1.4, 3)),
                    swirl: 0.35,
                });
            }
        };
    };

/** Grit and pebbles that can't lie still around whoever won't be moved: they lift off the ground, hang there and fall. */
export const createStones =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const follow = followPresence(stage);
        const pebbles = createStream(30);
        const dust = createStream(5);
        return (effect, seconds) => {
            const { position, radius } = effect;
            const { shown } = follow(effect, seconds);
            const pick = (low: number, high: number) => {
                const angle = Math.random() * TAU;
                const out = radius * between(low, high);
                return [
                    position.x + Math.cos(angle) * out,
                    0.05,
                    position.y + Math.sin(angle) * out,
                ] as const;
            };
            for (let i = pebbles(seconds * shown); i > 0; i--)
                stage.particles.emit('shards', {
                    position: pick(0.9, 1.7),
                    velocity: [between(-0.15, 0.15), between(1.1, 2.6), between(-0.15, 0.15)],
                    life: between(0.8, 1.4),
                    size: between(0.035, 0.095),
                    color: rgb(theme.main, between(0.5, 1.1)),
                    ...{ gravity: 3.4, drag: 0.6 },
                });
            for (let i = dust(seconds * shown); i > 0; i--)
                stage.particles.emit('smoke', {
                    position: pick(0.8, 1.5),
                    velocity: [between(-0.3, 0.3), between(0.1, 0.4), between(-0.3, 0.3)],
                    life: between(0.8, 1.4),
                    size: between(0.16, 0.3),
                    color: rgb(theme.main, 0.07, 0),
                    drag: 1,
                });
        };
    };

/** Covers whoever takes less damage: a thin skin of light, which streams over them and is clearest at its edge. */
export function createBubble(stage: Stage): Effect {
    const bubbles = stage.layer(createBubbles(stage.scene));
    return ({ theme }, { seed }) => {
        const follow = followPresence(stage);
        const start = stage.clock;
        return (effect, seconds) => {
            const { position, radius, height = 1 } = effect;
            const { x, y } = position;
            const { shown } = follow(effect, seconds);
            const grown = Math.min(1, (stage.clock - start) / 0.35);
            // It swells a little past its size as it closes, and again as it goes.
            const swell = 1 - (1 - grown) ** 3 + (1 - shown) * 0.12;
            const size = (Math.max(radius, height * 0.5) + 0.26) * (0.75 + 0.25 * swell);
            bubbles.add(
                [x, height * 0.5, y, size],
                [seed, grown * shown, 0, 0],
                rgb(theme.hot),
                rgb(theme.main),
            );
        };
    };
}

/** `place` is the centre and size. `state` is a seed and how much of it is there. */
function createBubbles(scene: THREE.Scene) {
    const place = four('place');
    const state = four('state');
    const material = createGlowingMaterial();
    material.positionNode = positionGeometry.mul(place.w).add(place.xyz);
    const edge = abs(normalView.z).oneMinus();
    const flow = positionGeometry
        .mul(vec3(1.5, 2.3, 1.5))
        .add(vec3(state.x, time.mul(-0.55), time.mul(0.2)));
    // Two noises that bend each other, so that it runs in veils rather than spots.
    const bent = mx_noise_float(flow.add(mx_noise_float(flow.mul(1.7)).mul(0.9)));
    const veil = abs(bent).oneMinus().max(0).pow(7);
    // Thin at the ground, where it would otherwise be cut off in a line.
    const footed = smoothstep(-0.95, -0.35, positionGeometry.y);
    material.colorNode = mix(four('main').xyz, four('hot').xyz, veil.mul(edge.max(0)).mul(0.7));
    material.opacityNode = edge
        .max(0)
        .pow(3.2)
        .mul(0.55)
        .add(veil.mul(edge.max(0).pow(1.3)).mul(0.5))
        .add(0.015)
        .mul(footed)
        .mul(state.y);
    const layer = createLayer(
        scene,
        new THREE.IcosahedronGeometry(1, 5),
        material,
        ['place', 'state', 'hot', 'main'],
        128,
    );
    layer.mesh.renderOrder = 5;
    return layer;
}
