import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, createStream, TAU } from '../stage.ts';

/** A magic circle that draws itself, while sparks are pulled in from around it. */
export const createCharge =
    (stage: Stage): Effect =>
    ({ palette }, { seed }) => {
        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        const sparks = createStream(260);

        return (effect, seconds) => {
            const { position, radius, progress } = effect;
            const { x, y } = position;
            const size = radius * (1.08 - 0.08 * progress);
            const spin = stage.clock * 1.4 + seed;
            stage.sigils.add([x, y, size, spin], [progress * 1.5, spin, 1.1, 0], hot, main);
            const glow = rgb(palette.main, progress * 0.9, progress);
            stage.glows.add([x, CHEST, y, 0.4 + progress * 1.3], glow);
            stage.flash(effect, 40 * progress, 0, 9);

            for (let i = sparks(seconds); i > 0; i--) {
                const angle = Math.random() * TAU;
                const out = radius * between(0.5, 1);
                stage.particles.emit('sparks', {
                    position: [x + Math.cos(angle) * out, 0.1, y + Math.sin(angle) * out],
                    velocity: [
                        -Math.cos(angle) * out * 2,
                        between(1, 4),
                        -Math.sin(angle) * out * 2,
                    ],
                    life: between(0.25, 0.5),
                    size: between(0.025, 0.055),
                    color: rgb(palette.main, between(1.5, 4)),
                    drag: 1,
                    stretch: 0.04,
                });
            }
        };
    };
