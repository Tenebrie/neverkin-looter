import type { Effect } from '../effects.ts';
import { createFour, setRgb } from '../instances.ts';
import { followPresence } from '../markPresence.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';

/** Bubbles that someone loses every second: a few at first, and more the less air there is left. */
const BUBBLES = { first: 1.2, last: 7 };

/** The air that whoever suffocates loses: bubbles from the head that rise, wobble and are gone, larger ones as it gets worse. */
export const createLostAir =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const follow = followPresence(stage);
        const next = createStream(1);
        const color = createFour();
        return (effect, seconds) => {
            const { position, facing, radius, height = 1 } = effect;
            const { much, shown } = follow(effect, seconds);
            const perSecond = BUBBLES.first + (BUBBLES.last - BUBBLES.first) * much * much;
            for (let i = next(seconds * perSecond * shown); i > 0; i--) {
                const [angle, out] = [Math.random() * TAU, radius * 0.4 * Math.random()];
                const ahead = radius * 0.35;
                // Mostly small ones, and now and then a big one.
                const size = between(0.03, 0.055) + Math.random() ** 4 * (0.05 + 0.07 * much);
                stage.particles.emit('bubbles', {
                    position: [
                        position.x + Math.cos(facing) * ahead + Math.cos(angle) * out,
                        height * between(0.75, 0.95),
                        position.y + Math.sin(facing) * ahead + Math.sin(angle) * out,
                    ],
                    // The big ones are faster.
                    velocity: [between(-0.08, 0.08), 0.45 + size * 6, between(-0.08, 0.08)],
                    life: between(1.2, 2),
                    size,
                    color: setRgb(color, Math.random() < 0.4 ? theme.hot : theme.main),
                    swirl: 0.07,
                });
            }
        };
    };
