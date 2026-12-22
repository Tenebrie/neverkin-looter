import * as THREE from 'three/webgpu';
import { abs, mix, normalize, sin, uv, vec3 } from 'three/tsl';
import type { Four } from '../instances.ts';
import { createLayer, four, createGlowingMaterial, rgb } from '../instances.ts';
import { ramp } from '../colorRamp.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, createStream, TAU } from '../stage.ts';
import { createRibbon } from '../ribbon.ts';

const STRANDS = 3;

/** Tendrils that drain someone, and a mark that closes in on them until it blows up. */
export function createLeech(stage: Stage): Effect {
    const tendrils = stage.layer(createTendrils(stage.scene));

    return ({ theme }, { seed, share }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const sparks = createStream(24);

        return (effect, seconds) => {
            const { position, origin = position, radius, progress } = effect;
            const { x, y } = position;
            const reach = Math.min(1, progress * 9);
            const strength = 2.6 * Math.sqrt(share) * Math.min(1, (0.75 - progress) * 5);
            for (let strand = 0; strand < STRANDS && strength > 0; strand++) {
                const from: Four = [x, 1.2, y, seed + strand * 0.37];
                const to: Four = [origin.x, 1.6, origin.y, stage.clock];
                const width = strand === 0 ? 0.2 : 0.1;
                tendrils.add(from, to, [reach, width, strength, 0], hot, main);
            }

            // Faster and faster towards the end.
            const spin = stage.clock * (1.5 + progress * 5) + seed * 9;
            const size = radius * (0.85 - 0.45 * progress ** 2);
            const brightness = (0.7 + 1.1 * progress ** 2) * share;
            stage.sigils.add([x, y, size, spin], [progress * 6, spin, brightness, 0], hot, main);
            const beat = 0.6 + 0.4 * Math.sin(progress ** 2 * 55);
            const glow = rgb(theme.main, (0.5 + progress * 1.6 * beat) * share, progress);
            stage.glows.add([x, CHEST, y, 0.5 + progress * 1.1 * beat], glow);

            for (let i = sparks(seconds); i > 0; i--) {
                const angle = Math.random() * TAU;
                stage.particles.emit('sparks', {
                    position: [x + Math.cos(angle) * size, 0.1, y + Math.sin(angle) * size],
                    velocity: [-Math.cos(angle) * 1.5, between(1, 3), -Math.sin(angle) * 1.5],
                    life: between(0.3, 0.7),
                    size: between(0.025, 0.055),
                    color: rgb(theme.main, between(1.5, 4)),
                    swirl: 0.6,
                });
            }
        };
    };
}

/**
 * Writhing strands that carry something from `from` to `to`. Both are a point, followed by a seed
 * and by the time in seconds. `state` is how far it reaches, width and brightness.
 */
function createTendrils(scene: THREE.Scene) {
    const from = four('from');
    const to = four('to');
    const state = four('state');
    const material = createGlowingMaterial();
    const span = to.xyz.sub(from.xyz);
    const sideways = normalize(vec3(span.z.negate(), 0.0001, span.x));
    material.vertexNode = createRibbon(
        (part) => {
            const t = part.mul(state.x);
            const loose = sin(t.mul(Math.PI));
            const wave = sin(t.mul(9).add(from.w.mul(20)).sub(to.w.mul(7)))
                .mul(0.22)
                .add(sin(t.mul(21).add(from.w.mul(50)).add(to.w.mul(11))).mul(0.07))
                .add(sin(from.w.mul(90)).mul(0.7));
            const arch = sin(from.w.mul(33)).mul(0.6).add(1.1);
            return from.xyz
                .add(span.mul(t))
                .add(sideways.mul(wave.mul(loose)))
                .add(vec3(0, loose.mul(arch), 0));
        },
        (part) => state.y.mul(sin(part.mul(Math.PI)).mul(0.5).add(0.5)),
    );
    const u = uv().x;
    const v = abs(uv().y.mul(2).sub(1));
    const pulses = sin(u.mul(16).sub(to.w.mul(26)).add(from.w.mul(60)))
        .mul(0.5)
        .add(0.5)
        .max(0)
        .pow(3);
    const core = ramp(0.35, 0, v);
    const halo = ramp(1, 0, v).max(0).pow(2);
    material.colorNode = mix(four('main').xyz, four('hot').xyz, core.mul(pulses.mul(0.6).add(0.4)));
    material.opacityNode = halo.mul(0.5).add(core).mul(pulses.mul(1.4).add(0.35)).mul(state.z);
    const strip = new THREE.PlaneGeometry(1, 1, 40, 1);
    const layer = createLayer(scene, strip, material, ['from', 'to', 'state', 'hot', 'main'], 256);
    layer.mesh.renderOrder = 5;
    return layer;
}
