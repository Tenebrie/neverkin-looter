import * as THREE from 'three/webgpu';
import { abs, float, mix, uv } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import type { Effect } from '../effects.ts';
import { createGlowingMaterial, createLayer, four, rgb } from '../instances.ts';
import { createStarLines, createStarSprites } from '../looks/constellations.ts';
import { followPresence } from '../markPresence.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut, TAU } from '../stage.ts';

// Everyone who shares hits has a calm star above them, and thin lines join those into one constellation. A hit runs along the
// lines from star to star.

/** Half as wide as a star is with its rays, in metres. */
const STAR = 0.42;
/** Seconds that a line takes to get from one star to the other. */
const DRAWS = 0.25;
/** The part of its time in which a pulse gets to the end of its line. */
const PULSE_RUNS = 0.35;

/** A star above whoever has it, which hangs there almost still. */
export function createNetStar(stage: Stage): Effect {
    const stars = stage.layer(createStarSprites(stage.scene, 128));
    return ({ theme }) => {
        const main = rgb(theme.main);
        const follow = followPresence(stage, 0.4);
        // Each breathes in its own time, slowly enough not to flicker.
        const phase = Math.random() * TAU;
        return (effect, seconds) => {
            const { shown } = follow(effect, seconds);
            const { x, y } = effect.position;
            const breath = Math.sin(stage.clock * 1.3 + phase);
            const up = (effect.height ?? 1) + breath * 0.02;
            const size = STAR * (0.94 + breath * 0.06) * (0.6 + 0.4 * shown);
            stars.add([x, up, y, size], [0, 0.8 * shown, 0, 0], main);
        };
    };
}

/** A thin line from one star to the next. */
export function createNetLine(stage: Stage): Effect {
    const lines = stage.layer(createStarLines(stage.scene, 128));
    return ({ theme }) => {
        const color = rgb(theme.main, 0.8);
        const start = stage.clock;
        return ({ origin, position, height = 1, originHeight = height, left = 1 }) => {
            if (!origin) return;
            const drawn = easeOut(Math.min(1, (stage.clock - start) / DRAWS));
            lines.add(
                [origin.x, originHeight, origin.y, 1 - left],
                [position.x, height, position.y, drawn],
                color,
            );
        };
    };
}

/** A hit that runs along a line, and what it does at its end. */
export function createNetPulse(stage: Stage): Effect {
    const pulses = stage.layer(createPulses(stage.scene));
    return ({ theme, position, height = 1, radius }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        for (let i = 0; i < 2; i++) {
            const angle = Math.random() * TAU;
            const speed = between(0.5, 1.1);
            stage.particles.emit('stars', {
                position: [
                    position.x + Math.cos(angle) * radius * 0.6,
                    height * between(0.4, 0.75),
                    position.y + Math.sin(angle) * radius * 0.6,
                ],
                velocity: [Math.cos(angle) * speed, 0.3, Math.sin(angle) * speed],
                ...{ size: between(0.18, 0.26), life: between(0.3, 0.45), drag: 4 },
                color: rgb(theme.main, 1.1),
            });
        }
        return ({ origin, position: to, originHeight = height, progress }) => {
            const runs = easeOut(Math.min(1, progress / PULSE_RUNS));
            const fades = Math.max(0, (progress - PULSE_RUNS) / (1 - PULSE_RUNS));
            const heat = (1 - fades) ** 2;
            stage.glows.add([to.x, height * 0.7, to.y, 0.5 + radius], rgb(theme.main, 0.3 * heat));
            if (!origin) return;
            pulses.add(
                [origin.x, originHeight, origin.y, runs],
                [to.x, height, to.y, fades],
                ...[hot, main],
            );
        };
    };
}

/** `from` and `to` are the ends of a line, with how far along it the pulse is and how much of it is gone. */
function createPulses(scene: THREE.Scene) {
    const [from, to] = [four('from'), four('to')];
    const material = createGlowingMaterial();
    material.vertexNode = createRibbon(
        (part) => mix(from.xyz, to.xyz, part),
        () => float(0.09),
    );
    const { x: along, y } = uv();
    const across = y.mul(2).sub(1);
    const near = across.mul(across);
    // Bright at its head, and behind that the line glows on for a moment.
    const behind = from.w.sub(along);
    const lit = ramp(-0.04, 0.02, behind).mul(behind.max(0).mul(-3).exp());
    const left = to.w.oneMinus().max(0).pow(2);
    material.colorNode = four('hot')
        .xyz.mul(near.mul(-40).exp())
        .add(four('main').xyz.mul(near.mul(-7).exp()).mul(0.55))
        .mul(lit)
        .mul(left)
        .mul(ramp(1, 0.75, abs(across)))
        .mul(0.8);
    const names = ['from', 'to', 'hot', 'main'];
    const layer = createLayer(scene, new THREE.PlaneGeometry(1, 1, 4, 1), material, names, 128);
    layer.mesh.renderOrder = 7;
    return layer;
}
