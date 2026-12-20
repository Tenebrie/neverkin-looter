import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';

/** Something sickly that rises from whoever withers. */
export const createWisps =
    (stage: Stage): Effect =>
    ({ palette }) => {
        const wisps = createStream(11);
        return ({ position, radius, height = 1 }, seconds) => {
            for (let i = wisps(seconds); i > 0; i--) {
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
                    color: rgb(palette.main, between(0.9, 1.8)),
                    swirl: 0.5,
                });
            }
        };
    };

/** A card that hangs over whoever is judged. */
export const createVerdict =
    (stage: Stage): Effect =>
    ({ palette }, { seed }) => {
        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        return ({ position: { x, y }, height = 1 }) => {
            const at = height + 1.25 + Math.sin(stage.clock * 3 + seed) * 0.08;
            const turn = Math.sin(stage.clock * 2 + seed) * 0.7;
            stage.cards.add([x, at, y, 0.8], [-0.5, turn, 0, 1.5], hot, main);
            stage.glows.add([x, at, y, 0.8], rgb(palette.main, 0.4));
        };
    };

/** Small moons that circle whoever is slowed. */
export const createMoons =
    (stage: Stage): Effect =>
    ({ palette }, { seed }) => {
        const main = rgb(palette.main, 1.6);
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
