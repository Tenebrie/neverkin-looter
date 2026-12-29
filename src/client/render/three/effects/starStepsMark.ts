import type { Effect } from '../effects.ts';
import { createFour, setRgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, TAU } from '../stage.ts';

/** How many stars a step leaves, one more or less by chance, and how far around the foot, in metres. */
const [EACH, AROUND] = [3, 0.22];

/** Stars where the feet come down that wear it. They stay there, twinkle, sink to the ground and go out. */
export const createStarSteps =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const watch = stage.watchLandings();
        const color = createFour();
        return (effect) => {
            for (const { x, z } of watch(effect)) {
                for (let i = Math.floor(EACH + Math.random()); i > 0; i--) {
                    const [angle, out] = [Math.random() * TAU, AROUND * Math.sqrt(Math.random())];
                    const height = between(0.12, 0.42);
                    const life = between(1.3, 2.2);
                    stage.particles.emit('twinkles', {
                        position: [x + Math.cos(angle) * out, height, z + Math.sin(angle) * out],
                        // As far as the ground, in all of its time and more slowly in the end.
                        velocity: [0, (-height * 0.8 * 1.5) / life, 0],
                        drag: 1.1 / life,
                        life,
                        // Mostly small ones, as in the sky.
                        size: between(0.08, 0.15) + 0.12 * Math.random() ** 3,
                        color: setRgb(color, Math.random() < 0.45 ? theme.hot : theme.main),
                        delay: between(0, 0.12),
                    });
                }
            }
        };
    };
