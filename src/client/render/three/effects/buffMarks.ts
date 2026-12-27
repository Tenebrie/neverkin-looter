import * as THREE from 'three/webgpu';
import { mx_noise_float, positionGeometry, uv, vec3 } from 'three/tsl';
import type { Vec2 } from '../../../../sim/world.ts';
import { ramp } from '../colorRamp.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { followPresence } from '../markPresence.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';

/** Somewhere around a body, this far out and up. */
function pickAround({ x, y }: Vec2, out: number, up: number) {
    const angle = Math.random() * TAU;
    return [x + Math.cos(angle) * out, up, y + Math.sin(angle) * out] as const;
}

/** Fumes that rise from whoever is poisoned or withers, slowly, with small bubbles in them. */
export const createWisps =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const follow = followPresence(stage);
        const fumes = createStream(2.6);
        const bubbles = createStream(2.6);
        return (effect, seconds) => {
            const { position, radius, height = 1 } = effect;
            const { much, shown } = follow(effect, seconds);
            const strength = (0.35 + 0.65 * much) * shown;
            const pick = (up: readonly [number, number]) =>
                pickAround(position, radius * between(0.5, 1), height * between(...up));
            for (let i = fumes(seconds * strength); i > 0; i--)
                stage.particles.emit('smoke', {
                    position: pick([0.25, 0.85]),
                    velocity: [between(-0.1, 0.1), between(0.25, 0.5), between(-0.1, 0.1)],
                    life: between(1.2, 1.9),
                    size: (0.17 + radius * 0.25) * between(0.8, 1.2),
                    color: rgb(theme.main, 0.11),
                    swirl: 0.15,
                });
            for (let i = bubbles(seconds * strength); i > 0; i--)
                stage.particles.emit('dew', {
                    position: pick([0.2, 0.8]),
                    velocity: [0, between(0.3, 0.6), 0],
                    life: between(0.8, 1.3),
                    size: between(0.025, 0.05),
                    color: rgb(theme.main, 0.9),
                    swirl: 0.12,
                });
        };
    };

/** A card that hangs over whoever is judged. */
export const createVerdict =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        return ({ position: { x, y }, height = 1 }) => {
            const at = height + 1.25 + Math.sin(stage.clock * 3 + seed) * 0.08;
            const turn = Math.sin(stage.clock * 2 + seed) * 0.7;
            stage.cards.add([x, at, y, 0.8], [-0.5, turn, 0, 1.5], hot, main);
            stage.glows.add([x, at, y, 0.8], rgb(theme.main, 0.4));
        };
    };

/** Small moons that circle whoever is slowed. */
export const createMoons =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const main = rgb(theme.main, 1.6);
        return ({ position: { x, y }, radius, height = 1 }) => {
            for (const side of [0, Math.PI]) {
                const angle = stage.clock * 2.2 + seed + side;
                const out = radius + 0.3;
                stage.glows.add(
                    [x + Math.cos(angle) * out, height * 0.75, y + Math.sin(angle) * out, 0.2],
                    main,
                );
            }
        };
    };

/** Drops that well up on whoever bleeds and fall, and what they leave on the ground, which dries soon. */
export function createDrops(stage: Stage, looks: Looks): Effect {
    const stains = stage.layer(createStains(stage.scene));
    return ({ theme }) => {
        const main = rgb(theme.main);
        const follow = followPresence(stage);
        const drops = createStream(6);
        let fallen: { at: number; x: number; y: number; size: number; seed: number }[] = [];
        return (effect, seconds) => {
            const { position, radius, height = 1 } = effect;
            const { much, shown } = follow(effect, seconds);
            for (let i = drops(seconds * (0.3 + 0.7 * much) * shown); i > 0; i--) {
                const up = height * between(0.3, 0.65);
                const at = pickAround(position, radius, up);
                const [dx, dz] = [(at[0] - position.x) * 0.5, (at[2] - position.y) * 0.5];
                const takes = Math.sqrt(up / 5);
                looks.physical.fleck(theme, {
                    position: at,
                    velocity: [dx, between(0, 0.4), dz],
                    life: takes * 1.4,
                    size: between(0.1, 0.17),
                    color: main,
                    gravity: 10,
                });
                if (Math.random() < 0.6)
                    fallen.push({
                        at: stage.clock + takes,
                        x: at[0] + dx * takes * 0.6,
                        y: at[2] + dz * takes * 0.6,
                        size: between(0.09, 0.2),
                        seed: Math.random() * 40,
                    });
            }
            fallen = fallen.filter(({ at }) => stage.clock - at < STAIN_SECONDS);
            for (const { at, x, y, size, seed } of fallen) {
                const aged = (stage.clock - at) / STAIN_SECONDS;
                if (aged >= 0) stains.add([x, y, size, seed], [aged, effect.left ?? 1, 0, 0], main);
            }
        };
    };
}

/** Seconds until a drop on the ground has dried. */
const STAIN_SECONDS = 1.8;

/** Small dark stains. `place` is where on the ground, half the size and a seed. `state` is the age, up to 1, and how much shows. */
function createStains(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    const { x, y } = positionGeometry.xy.mul(2).mul(place.z);
    material.positionNode = vec3(place.x.add(x), 0.03, place.y.sub(y));
    const point = uv().mul(2).sub(1);
    const ragged = mx_noise_float(vec3(point.mul(1.7), place.w)).mul(0.45);
    const spread = state.x.mul(-9).exp().oneMinus().mul(0.75);
    const cover = ramp(0, 0.16, spread.sub(point.length()).add(ragged.mul(spread)))
        .mul(ramp(1, 0.35, state.x))
        .mul(ramp(1, 0.85, point.length()))
        .mul(state.y);
    material.colorNode = four('main').xyz.mul(cover).mul(state.x.mul(-4).exp().mul(0.12).add(0.05));
    material.opacityNode = cover.mul(0.6);
    const square = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, square, material, ['place', 'state', 'main'], 384);
    layer.mesh.renderOrder = 1;
    return layer;
}

/** Small lights that climb up whoever is healing. */
export const createSprouts =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const sprouts = createStream(9);
        return ({ position, radius }, seconds) => {
            for (let i = sprouts(seconds); i > 0; i--) {
                const angle = stage.clock * 3 + seed + (i % 2) * Math.PI;
                stage.particles.emit('sparks', {
                    position: [
                        position.x + Math.cos(angle) * (radius + 0.15),
                        0.15,
                        position.y + Math.sin(angle) * (radius + 0.15),
                    ],
                    velocity: [0, between(1.4, 2.2), 0],
                    life: between(0.6, 1),
                    size: between(0.05, 0.08),
                    color: rgb(theme.main, between(0.9, 1.7)),
                    swirl: 0.4,
                });
            }
        };
    };

/** Drops of warm light that well up around whoever recovers. Quiet, as it lasts through whole fights. */
export const createRegrowth =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const follow = followPresence(stage);
        const drops = createStream(4.5);
        return (effect, seconds) => {
            const { position, radius, height = 1 } = effect;
            const { much, shown } = follow(effect, seconds);
            const strength = (0.35 + 0.65 * much) * shown;
            for (let i = drops(seconds * strength); i > 0; i--)
                stage.particles.emit('dew', {
                    position: pickAround(
                        position,
                        radius * between(0.9, 1.25),
                        height * between(0.05, 0.6),
                    ),
                    velocity: [0, between(0.35, 0.65), 0],
                    life: between(1.1, 1.7),
                    size: between(0.03, 0.065),
                    color: rgb(theme.main, 1),
                    swirl: 0.15,
                });
            stage.glows.add(
                [position.x, height * 0.3, position.y, radius * 1.4 + 0.3],
                rgb(theme.main, 0.1 * strength),
            );
        };
    };
