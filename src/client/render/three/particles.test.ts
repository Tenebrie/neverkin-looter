import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { Particle } from './particles.ts';
import { createParticles } from './particles.ts';

const SPARK: Particle = {
    ...{ position: [0, 1, 0], velocity: [0, 1, 0], life: 0.5, size: 0.1, color: [1, 1, 1, 0] },
};

/** Particles that have already prepared their shaders, and how many kinds of them are drawn. */
function setup() {
    const scene = new THREE.Scene();
    const particles = createParticles(scene);
    const countDrawn = () => scene.children.filter(({ visible }) => visible).length;
    particles.advance(1);
    return { scene, particles, countDrawn };
}

it('draws every kind once, to prepare its shader, and then none without particles', () => {
    const { scene, particles, countDrawn } = setup();
    expect(countDrawn()).toBe(scene.children.length);
    particles.advance(1.1);
    expect(countDrawn()).toBe(0);
});

it('draws a kind until the last of its particles is gone, also one that comes later', () => {
    const { particles, countDrawn } = setup();
    particles.emit('sparks', { ...SPARK, delay: 1 });
    particles.emit('sparks', SPARK);
    for (const [now, drawn] of [
        [1.1, 1],
        // The first is gone, and the other hasn't appeared.
        [1.8, 1],
        [2.49, 1],
        [2.6, 0],
    ] as const) {
        particles.advance(now);
        expect(countDrawn(), `at ${now}`).toBe(drawn);
    }
    particles.emit('sparks', SPARK);
    particles.advance(2.7);
    expect(countDrawn()).toBe(1);
});
