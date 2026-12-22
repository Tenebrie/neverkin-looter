import * as THREE from 'three/webgpu';
import { abs, cos, normalView, positionGeometry, sin, vec3 } from 'three/tsl';
import type { Effect } from '../effects.ts';
import { createLayer, four, rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';

// What shows how a special monster is special. Each one can be told apart at a glance, without
// marking the ground, because that is for what can hurt us.

/** Something is burning inside, and it beats faster than a heart should. */
export const createEmbers =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const embers = createStream(14);
        return ({ position: { x, y }, radius, height = 1 }, seconds) => {
            const beat = Math.max(0, Math.sin(stage.clock * 7 + seed)) ** 3;
            stage.glows.add(
                [x, height * 0.6, y, radius * (1.5 + beat * 0.8)],
                rgb(theme.main, 0.5 + beat * 1.1),
            );
            for (let i = embers(seconds); i > 0; i--) {
                const angle = Math.random() * TAU;
                stage.particles.emit('sparks', {
                    position: [
                        x + Math.cos(angle) * radius * 0.7,
                        height * between(0.5, 1),
                        y + Math.sin(angle) * radius * 0.7,
                    ],
                    velocity: [between(-0.6, 0.6), between(1.2, 2.6), between(-0.6, 0.6)],
                    life: between(0.4, 0.9),
                    size: between(0.04, 0.08),
                    color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(2, 4)),
                    swirl: 0.8,
                });
            }
        };
    };

/** Steam from someone who is very angry. */
export const createFumes =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const fumes = createStream(20);
        return ({ position: { x, y }, radius, height = 1 }, seconds) => {
            for (let i = fumes(seconds); i > 0; i--) {
                const side = Math.random() < 0.5 ? -1 : 1;
                stage.particles.emit('sparks', {
                    position: [x + side * radius * 0.8, height * between(0.75, 0.95), y],
                    velocity: [side * between(1.5, 3), between(1, 2.2), between(-0.8, 0.8)],
                    life: between(0.25, 0.5),
                    size: between(0.05, 0.1),
                    color: rgb(theme.main, between(1.5, 3)),
                    drag: 3,
                    stretch: 0.07,
                });
            }
        };
    };

/** The parts of it that can't wait to be on their own. */
export const createTwins =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const main = rgb(theme.main, 1.8);
        return ({ position: { x, y }, radius, height = 1 }) => {
            for (let i = 0; i < 3; i++) {
                const angle = stage.clock * 1.6 + seed + (i * TAU) / 3;
                const out = radius * 0.6 * (1 + Math.sin(stage.clock * 4 + seed));
                stage.glows.add(
                    [x + Math.cos(angle) * out, height * 0.55, y + Math.sin(angle) * out, 0.42],
                    main,
                );
            }
        };
    };

/** Small sparks that jump all over it. */
export const createStatic =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const sparks = createStream(26);
        return ({ position: { x, y }, radius, height = 1, progress }, seconds) => {
            for (let i = sparks(seconds * (0.3 + 0.7 * progress)); i > 0; i--) {
                const angle = Math.random() * TAU;
                const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
                stage.particles.emit('sparks', {
                    position: [x + dx * radius, height * between(0.15, 1.1), y + dz * radius],
                    velocity: [between(-5, 5), between(-4, 4), between(-5, 5)],
                    life: between(0.06, 0.16),
                    size: between(0.04, 0.07),
                    color: rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(3, 6)),
                    stretch: 0.05,
                });
            }
        };
    };

/** A crown of light. Whoever wears it is the one to kill first. */
export const createHalo =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const main = rgb(theme.main, 1.9);
        return ({ position: { x, y }, radius, height = 1 }) => {
            const points = 8;
            for (let i = 0; i < points; i++) {
                const angle = stage.clock * 0.9 + seed + (i * TAU) / points;
                const up = height + 0.2 + (i % 2) * 0.16;
                const out = radius * 0.85;
                stage.glows.add(
                    [x + Math.cos(angle) * out, up, y + Math.sin(angle) * out, 0.22],
                    main,
                );
            }
        };
    };

/** Rocks that circle whoever won't be moved. */
export function createStones(stage: Stage): Effect {
    const stones = stage.layer(createRocks(stage.scene));
    return ({ theme }, { seed }) => {
        const main = rgb(theme.main);
        return ({ position: { x, y }, radius, height = 1 }) => {
            for (let i = 0; i < 4; i++) {
                const angle = stage.clock * 0.8 + seed + (i * TAU) / 4;
                const out = radius + 0.35;
                const up = height * (i % 2 === 0 ? 0.35 : 0.65);
                stones.add(
                    [x + Math.cos(angle) * out, up, y + Math.sin(angle) * out, 0.2],
                    [stage.clock * 1.3 + i * 2 + seed, 0, 0, 0],
                    main,
                );
            }
        };
    };
}

/** Covers whoever takes less damage. */
export function createBubble(stage: Stage): Effect {
    const bubbles = stage.layer(createBubbles(stage.scene));
    return ({ theme }) => {
        const main = rgb(theme.main);
        const start = stage.clock;
        return ({ position: { x, y }, radius, height = 1 }) => {
            const grown = Math.min(1, (stage.clock - start) / 0.18);
            const size = (Math.max(radius, height * 0.5) + 0.3) * grown;
            const pulse = 0.75 + Math.sin(stage.clock * 4 + x) * 0.12;
            bubbles.add([x, height * 0.5, y, size], [main[0], main[1], main[2], pulse]);
        };
    };
}

/** `place` is the centre and size. `turn` starts with how far it is turned. */
function createRocks(scene: THREE.Scene) {
    const place = four('place');
    const turn = four('turn');
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, flatShading: true });
    const { x, y, z } = positionGeometry;
    const turned = vec3(
        x.mul(cos(turn.x)).sub(z.mul(sin(turn.x))),
        y,
        x.mul(sin(turn.x)).add(z.mul(cos(turn.x))),
    );
    material.positionNode = turned.mul(place.w).add(place.xyz);
    material.colorNode = four('main').xyz;
    material.emissiveNode = four('main').xyz.mul(0.25);
    const rock = new THREE.DodecahedronGeometry(1);
    return createLayer(scene, rock, material, ['place', 'turn', 'main'], 128);
}

/** Only their edges show. `place` is the centre and size. `shine` is the colour and brightness. */
function createBubbles(scene: THREE.Scene) {
    const place = four('place');
    const shine = four('shine');
    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    material.positionNode = positionGeometry.mul(place.w).add(place.xyz);
    const edge = abs(normalView.z).oneMinus();
    material.colorNode = shine.xyz.mul(edge.max(0).pow(2.5).mul(1.2).add(0.05)).mul(shine.w);
    const layer = createLayer(
        scene,
        new THREE.IcosahedronGeometry(1, 4),
        material,
        ['place', 'shine'],
        128,
    );
    layer.mesh.renderOrder = 5;
    return layer;
}
