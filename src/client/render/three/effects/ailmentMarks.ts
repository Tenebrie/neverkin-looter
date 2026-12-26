import * as THREE from 'three/webgpu';
import { abs, cos, normalView, positionGeometry, sin, vec3 } from 'three/tsl';
import type { Effect } from '../effects.ts';
import type { Four } from '../instances.ts';
import { createLayer, four, rgb } from '../instances.ts';
import type { Looks } from '../looks/allLooks.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';

// What the effects of cold look like on whoever has them.

/** Rime that forms at the feet, and motes of frost that drift down around whoever is chilled. */
export const createFrost =
    (stage: Stage, looks: Looks): Effect =>
    ({ theme }) => {
        const motes = createStream(30);
        const rime = createStream(14);
        return ({ position: { x, y }, radius, height = 1, progress }, seconds) => {
            const cold = 0.25 + 0.75 * progress;
            // Rime on the ground, wider the colder.
            stage.glows.add([x, 0.08, y, radius * (1.2 + cold)], rgb(theme.main, 0.35 * cold));
            for (let i = motes(seconds * cold); i > 0; i--) {
                const angle = Math.random() * TAU;
                const out = radius * between(0.4, 1.2);
                stage.particles.emit('sparks', {
                    position: [
                        x + Math.cos(angle) * out,
                        height * between(0.7, 1.2),
                        y + Math.sin(angle) * out,
                    ],
                    velocity: [between(-0.2, 0.2), between(-0.7, -0.3), between(-0.2, 0.2)],
                    life: between(0.8, 1.3),
                    size: between(0.035, 0.06),
                    color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.2, 2.4)),
                    swirl: 0.3,
                });
            }
            for (let i = rime(seconds * cold); i > 0; i--) {
                const angle = Math.random() * TAU;
                const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
                looks.cold.fleck(theme, {
                    position: [x + dx * radius, 0.05, y + dz * radius],
                    velocity: [dx * 0.3, 0.15, dz * 0.3],
                    life: between(0.4, 0.7),
                    size: between(0.05, 0.08),
                    color: rgb(theme.main, 0.9),
                });
            }
        };
    };

/** How many crystals grow around whoever is frozen. */
const CRYSTALS = 9;
/** Seconds for the ice to close. */
const FREEZE_SECONDS = 0.14;

/** Ice that closes around whoever is frozen: crystals that lean out, and a shell inside them. */
export function createIce(stage: Stage): Effect {
    const crystals = stage.layer(createCrystals(stage.scene));
    const shells = stage.layer(createShells(stage.scene));
    return ({ theme }, { seed }) => {
        const main = rgb(theme.main);
        const hot = rgb(theme.hot, 1.4);
        const start = stage.clock;
        return ({ position: { x, y }, radius, height = 1 }) => {
            const grown = Math.min(1, (stage.clock - start) / FREEZE_SECONDS);
            // Overshoots a little, so that it snaps shut.
            const snap = grown < 1 ? grown * (1.25 - 0.25 * grown) : 1;
            for (let i = 0; i < CRYSTALS; i++) {
                const angle = seed + (i * TAU) / CRYSTALS + Math.sin(i * 7.3) * 0.3;
                const out = radius * (0.75 + 0.2 * Math.sin(i * 3.1));
                const tall = height * (0.55 + 0.35 * ((i * 0.618) % 1)) * snap;
                crystals.add(
                    [x + Math.cos(angle) * out, 0, y + Math.sin(angle) * out, tall],
                    [angle, -0.35 - 0.15 * Math.sin(i * 5.7), 0, 0],
                    i % 3 === 0 ? hot : main,
                );
            }
            const size = (Math.max(radius, height * 0.45) + 0.15) * snap;
            shells.add([x, height * 0.45, y, size], [main[0], main[1], main[2], 0.9]);
        };
    };
}

/** Long, sharp crystals that stand on the ground. `place` is the foot and height. `turn` is the
 * way it leans and how far. */
function createCrystals(scene: THREE.Scene) {
    const place = four('place');
    const turn = four('turn');
    const material = new THREE.MeshStandardNodeMaterial({
        roughness: 0.15,
        metalness: 0.1,
        flatShading: true,
        transparent: true,
        opacity: 0.85,
    });
    const shape = positionGeometry.mul(vec3(0.16, 0.5, 0.16)).add(vec3(0, 0.5, 0));
    // Leans outward, then faces the way it stands.
    const leaned = vec3(
        shape.x.mul(cos(turn.y)).sub(shape.y.mul(sin(turn.y))),
        shape.x.mul(sin(turn.y)).add(shape.y.mul(cos(turn.y))),
        shape.z,
    );
    const faced = vec3(
        leaned.x.mul(cos(turn.x)).sub(leaned.z.mul(sin(turn.x))),
        leaned.y,
        leaned.x.mul(sin(turn.x)).add(leaned.z.mul(cos(turn.x))),
    );
    // Leaning by a negative angle around z tips the top towards +x, which faces outward.
    material.positionNode = faced.mul(vec3(place.w, place.w, place.w)).add(place.xyz);
    material.colorNode = four('main').xyz;
    material.emissiveNode = four('main').xyz.mul(0.55);
    return createLayer(
        scene,
        new THREE.OctahedronGeometry(1),
        material,
        ['place', 'turn', 'main'],
        256,
    );
}

/** A pale shell that is brighter at its edges, like a block of clear ice. */
function createShells(scene: THREE.Scene) {
    const place = four('place');
    const shine = four('shine');
    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    material.positionNode = positionGeometry.mul(place.w).add(place.xyz);
    const edge = abs(normalView.z).oneMinus();
    material.colorNode = shine.xyz.mul(edge.max(0).pow(1.5).mul(0.9).add(0.12)).mul(shine.w);
    const layer = createLayer(
        scene,
        new THREE.IcosahedronGeometry(1, 1),
        material,
        ['place', 'shine'],
        64,
    );
    layer.mesh.renderOrder = 5;
    return layer;
}

/** How long a tongue of fire lasts, in seconds. */
const TONGUE_SECONDS = 0.55;

/**
 * Tongues of fire that lick up whoever burns, embers, and smoke above them. More, the hotter. The
 * tongues are soft lights that rise, shrink and cool from the hottest colour to the deepest.
 */
export function createFlames(stage: Stage): Effect {
    return ({ theme }, { seed }) => {
        const [hot, main, deep] = [rgb(theme.hot), rgb(theme.main), rgb(theme.deep)];
        const cooled = (age: number): Four => {
            const [from, to, at]: [Four, Four, number] =
                age < 0.4 ? [hot, main, age / 0.4] : [main, deep, (age - 0.4) / 0.6];
            const bright = 4 * (1 - age) ** 1.2;
            const blend = (c: 0 | 1 | 2) => (from[c] + (to[c] - from[c]) * at) * bright;
            return [blend(0), blend(1), blend(2), 0];
        };
        const lit = createStream(24);
        const embers = createStream(18);
        const licks = createStream(45);
        const smoke = createStream(5);
        const burning: { born: number; angle: number; out: number; up: number; size: number }[] =
            [];
        return ({ position: { x, y }, radius, height = 1, progress }, seconds) => {
            const heat = 0.35 + 0.65 * progress;
            const now = stage.clock;
            for (let i = lit(seconds * heat); i > 0; i--) {
                burning.push({
                    born: now,
                    angle: Math.random() * TAU,
                    out: radius * between(0.8, 1.05),
                    up: height * between(0.05, 0.55),
                    size: between(0.32, 0.5) * (0.6 + 0.5 * heat) * Math.max(1, radius * 1.5),
                });
            }
            while (burning.length > 0 && now - burning[0]!.born > TONGUE_SECONDS) burning.shift();
            for (const [i, tongue] of burning.entries()) {
                const age = (now - tongue.born) / TONGUE_SECONDS;
                const sway = Math.sin(now * 9 + i) * 0.05;
                stage.glows.add(
                    [
                        x + Math.cos(tongue.angle) * tongue.out + sway,
                        tongue.up + age * 0.9 * height,
                        y + Math.sin(tongue.angle) * tongue.out,
                        tongue.size * (1 - age * 0.5),
                    ],
                    cooled(age),
                );
            }
            const flicker = 0.8 + 0.2 * Math.sin(now * 19 + seed) * Math.sin(now * 7);
            stage.glows.add(
                [x, height * 0.5, y, radius * 2 * heat],
                rgb(theme.main, 0.7 * flicker * heat),
            );
            // Licks of flame: long, bright streaks that leap up from the edge of the body.
            for (let i = licks(seconds * heat); i > 0; i--) {
                const angle = Math.random() * TAU;
                const out = radius * between(0.85, 1.05);
                stage.particles.emit('sparks', {
                    position: [
                        x + Math.cos(angle) * out,
                        height * between(0.05, 0.7),
                        y + Math.sin(angle) * out,
                    ],
                    velocity: [Math.cos(angle) * 0.3, between(2.5, 4.2), Math.sin(angle) * 0.3],
                    life: between(0.2, 0.38),
                    size: between(0.08, 0.13),
                    color: rgb(Math.random() < 0.45 ? theme.hot : theme.main, between(3, 5)),
                    drag: 2,
                    stretch: 0.11,
                    swirl: 1.2,
                });
            }
            for (let i = embers(seconds * heat); i > 0; i--) {
                const angle = Math.random() * TAU;
                stage.particles.emit('sparks', {
                    position: [
                        x + Math.cos(angle) * radius * 0.6,
                        height * between(0.3, 0.9),
                        y + Math.sin(angle) * radius * 0.6,
                    ],
                    velocity: [between(-0.5, 0.5), between(1.5, 3), between(-0.5, 0.5)],
                    life: between(0.4, 0.9),
                    size: between(0.03, 0.06),
                    color: rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(2, 4)),
                    drag: 1,
                    swirl: 0.9,
                });
            }
            for (let i = smoke(seconds * heat); i > 0; i--) {
                stage.particles.emit('smoke', {
                    position: [
                        x + between(-0.2, 0.2),
                        height * between(1, 1.2),
                        y + between(-0.2, 0.2),
                    ],
                    velocity: [between(-0.2, 0.2), between(0.8, 1.3), between(-0.2, 0.2)],
                    life: between(0.7, 1.1),
                    size: between(0.25, 0.4),
                    color: rgb(theme.deep, 0.3),
                    swirl: 0.3,
                });
            }
        };
    };
}
