import * as THREE from 'three/webgpu';
import { abs, max, mix, uv, vec3 } from 'three/tsl';
import type { Four } from '../instances.ts';
import { createLayer, four, createGlowingMaterial, rgb } from '../instances.ts';
import { ramp } from '../colorRamp.ts';
import type { FlyingEffect } from '../effects.ts';
import { getBodyLeft } from '../flightEnds.ts';
import type { Stage } from '../stage.ts';
import { between, createStream } from '../stage.ts';
import { createRibbon } from '../ribbon.ts';

/** The part of its flight that its tail covers, and seconds for that to run out. */
const TAIL = { part: 0.4, seconds: 0.4 };
/** How high it flies above the straight line to its landing. */
const ARC = { base: 1.2, perUnit: 0.22 };
const HAND = 0.6;

/** A burning ball that flies in a curve, with a tail and embers. */
export function createOrb(stage: Stage): FlyingEffect {
    const trails = stage.layer(createTrails(stage.scene));

    return ({ theme }) => {
        const [hot, main] = [rgb(theme.hot, 1.4), rgb(theme.main, 1.4)];
        const embers = createStream(150);

        return ({ part: progress, ended }, effect, seconds) => {
            const { position, origin = position } = effect;
            const distance = Math.hypot(position.x - origin.x, position.y - origin.y);
            const top = ARC.base + distance * ARC.perUnit;
            const x = origin.x + (position.x - origin.x) * progress;
            const z = origin.y + (position.y - origin.y) * progress;
            const height = HAND * (1 - progress) + top * 4 * progress * (1 - progress) + 0.15;

            const from: Four = [origin.x, HAND, origin.y, progress];
            const left = ended ? Math.max(0, 1 - ended.seconds / TAIL.seconds) : 1;
            if (left > 0)
                trails.add(
                    from,
                    [position.x, position.y, top, TAIL.part * left],
                    ended ? rgb(theme.hot, 1.4 * left) : hot,
                    ended ? rgb(theme.main, 1.4 * left) : main,
                );
            const shown = getBodyLeft(ended);
            if (shown <= 0) return;
            const pulse = 1 + Math.sin(stage.clock * 45) * 0.15;
            stage.glows.add(
                [x, height, z, 0.95 * pulse],
                rgb(theme.main, 1.5 * shown, 1.2 * shown),
            );
            stage.glows.add([x, height, z, 0.34], rgb(theme.hot, 5 * shown));
            if (!ended) stage.flash({ theme, position: { x, y: z } }, 25, 0, 9, height);

            for (let i = embers(seconds); i > 0; i--) {
                stage.particles.emit('sparks', {
                    position: [x, height, z],
                    velocity: [between(-1.5, 1.5), between(-1, 1.5), between(-1.5, 1.5)],
                    life: between(0.25, 0.8),
                    size: between(0.03, 0.08),
                    color: rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(1.6, 4.5)),
                    drag: 1.5,
                    gravity: 5,
                    swirl: 0.5,
                });
            }
        };
    };
}

/**
 * The tail of something thrown. `from` is the start and progress. `to` is the landing's x and z,
 * the top of the curve, and how much of the flight the tail covers.
 */
function createTrails(scene: THREE.Scene) {
    const from = four('from');
    const to = four('to');
    const material = createGlowingMaterial();
    material.vertexNode = createRibbon(
        (part) => {
            const t = max(from.w.sub(part.oneMinus().mul(to.w)), 0);
            const height = from.y.mul(t.oneMinus()).add(to.z.mul(4).mul(t).mul(t.oneMinus()));
            return vec3(mix(from.x, to.x, t), height, mix(from.z, to.y, t));
        },
        (part) => part.max(0).pow(0.8).mul(0.3),
    );
    const u = uv().x;
    const v = abs(uv().y.mul(2).sub(1));
    const core = ramp(0.5, 0, v).mul(u.max(0).pow(2));
    material.colorNode = mix(four('main').xyz, four('hot').xyz, core);
    material.opacityNode = ramp(1, 0, v).max(0).pow(1.5).mul(u.max(0).pow(1.5)).add(core).mul(2.5);
    const strip = new THREE.PlaneGeometry(1, 1, 32, 1);
    const layer = createLayer(scene, strip, material, ['from', 'to', 'hot', 'main'], 32);
    layer.mesh.renderOrder = 5;
    return layer;
}
