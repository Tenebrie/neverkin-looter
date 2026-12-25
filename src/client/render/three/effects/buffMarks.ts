import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';

/** Something sickly that rises from whoever withers. */
export const createWisps =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const wisps = createStream(22);
        return ({ position, radius, height = 1, progress }, seconds) => {
            for (let i = wisps(seconds * (0.3 + 0.7 * progress)); i > 0; i--) {
                const angle = Math.random() * TAU;
                stage.particles.emit('sparks', {
                    position: [
                        position.x + Math.cos(angle) * radius,
                        between(0.2, 0.8) * height,
                        position.y + Math.sin(angle) * radius,
                    ],
                    velocity: [0, between(0.6, 1.4), 0],
                    life: between(0.5, 0.9),
                    size: between(0.05, 0.1),
                    color: rgb(theme.main, between(0.9, 1.8)),
                    swirl: 0.5,
                });
            }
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

/** A spear stuck in whoever is held by it, leaning the way it came from. */
export const createPin =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const length = 2;
        const pitch = -1.05;
        const [x, z] = [Math.cos(seed), Math.sin(seed)];
        return ({ position }) => {
            // Its tip is in the ground below them.
            const back = (Math.cos(pitch) * length) / 2;
            const height = 0.05 - (Math.sin(pitch) * length) / 2;
            stage.spears.add(
                [position.x - x * back, height, position.y - z * back, length],
                [seed, pitch, 0.13, 1],
                hot,
                main,
            );
        };
    };

/** How many are drawn for a mark at its strongest. */
const MOST_STUCK = 5;

/** Little spears that stick out of whoever is impaled, one for each. */
export const createStuckSpears =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const length = 1;
        return ({ position, height = 1, progress }) => {
            const count = Math.round(progress * MOST_STUCK);
            for (let index = 0; index < count; index++) {
                // Apart from each other, and each stays where it is when another one comes.
                const yaw = seed + index * 2.4;
                const pitch = -0.35 - 0.25 * (index % 3);
                const out = (Math.cos(pitch) * length) / 2;
                const at = height * (0.5 + 0.09 * ((index * 2) % 5));
                stage.spears.add(
                    [
                        position.x - Math.cos(yaw) * out,
                        at - (Math.sin(pitch) * length) / 2,
                        position.y - Math.sin(yaw) * out,
                        length,
                    ],
                    [yaw, pitch, 0.075, 1.2],
                    hot,
                    main,
                );
            }
        };
    };

/** Drops that fall from whoever bleeds. */
export const createDrops =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const drops = createStream(24);
        return ({ position, radius, height = 1, progress }, seconds) => {
            for (let i = drops(seconds * (0.25 + 0.75 * progress)); i > 0; i--) {
                const angle = Math.random() * TAU;
                stage.particles.emit('shards', {
                    position: [
                        position.x + Math.cos(angle) * radius,
                        between(0.4, 0.7) * height,
                        position.y + Math.sin(angle) * radius,
                    ],
                    velocity: [Math.cos(angle) * 0.6, between(0.2, 1), Math.sin(angle) * 0.6],
                    life: between(0.4, 0.7),
                    size: between(0.05, 0.1),
                    // Darker than any body, so that it shows on red ones too.
                    color: rgb(Math.random() < 0.3 ? theme.hot : theme.deep, 1.2),
                    gravity: 10,
                });
            }
        };
    };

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

/** A few motes that drift up around whoever recovers. Quiet, as it lasts through whole fights. */
export const createRegrowth =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const motes = createStream(5);
        return ({ position, radius, height = 1, progress }, seconds) => {
            for (let i = motes(seconds * (0.4 + 0.6 * progress)); i > 0; i--) {
                const angle = Math.random() * TAU;
                stage.particles.emit('sparks', {
                    position: [
                        position.x + Math.cos(angle) * (radius + 0.1),
                        between(0.1, 0.5) * height,
                        position.y + Math.sin(angle) * (radius + 0.1),
                    ],
                    velocity: [0, between(0.4, 0.8), 0],
                    life: between(0.8, 1.2),
                    size: between(0.04, 0.07),
                    color: rgb(theme.main, between(0.7, 1.2)),
                    swirl: 0.3,
                });
            }
        };
    };

/** What anyone sees after being hit on the head hard enough. */
export const createStars =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const main = rgb(theme.main, 2.2);
        return ({ position: { x, y }, radius, height = 1 }) => {
            for (let i = 0; i < 4; i++) {
                const angle = stage.clock * 3.5 + seed + (i * TAU) / 4;
                const up = height + 0.35 + Math.sin(angle * 2) * 0.12;
                stage.glows.add(
                    [x + Math.cos(angle) * radius, up, y + Math.sin(angle) * radius, 0.3],
                    main,
                );
            }
        };
    };

/** Dots of the spiral, how often it winds around, and how far it leans towards the camera. */
const SPIRAL = { dots: 16, turns: 1.6, lean: 0.55 };

/** A small spiral that turns over the head of whoever is dazed, and looks nothing like the stars of a stun. */
export const createSpiral =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const main = rgb(theme.main, 1.7);
        return ({ position: { x, y }, radius, height = 1 }) => {
            const size = 0.25 + radius * 0.45;
            for (let dot = 0; dot < SPIRAL.dots; dot++) {
                const part = (dot + 1) / SPIRAL.dots;
                const angle = seed + part * SPIRAL.turns * TAU - stage.clock * 6;
                const [side, away] = [Math.cos(angle) * part * size, Math.sin(angle) * part * size];
                stage.glows.add(
                    [
                        x + side,
                        height + 0.45 + away * Math.sin(SPIRAL.lean),
                        y - away * Math.cos(SPIRAL.lean),
                        0.07 + 0.09 * part,
                    ],
                    main,
                );
            }
        };
    };
