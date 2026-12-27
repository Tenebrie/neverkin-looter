import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import { createRisingStars } from '../risingStars.ts';
import type { StarTrails } from '../starTrails.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, easeOut, TAU } from '../stage.ts';

/**
 * Something never seen before is revealed in someone's hands: a fountain of sparks rises around
 * them and rains down, stars circle at their feet and a ring runs out, and they glow for a moment.
 * Larger than a landing, so that the whole party notices, but bright rather than violent.
 */
export const createReveal =
    (stage: Stage, layStars: StarTrails): Effect =>
    (effect, { seed, share }) => {
        const { position, radius, theme } = effect;
        const { x, y } = position;
        for (let i = 0; i < Math.round(110 * share); i++) {
            const angle = Math.random() * TAU;
            const out = between(0.4, 2.6);
            const from = between(0.1, 0.5);
            stage.particles.emit('sparks', {
                position: [
                    x + Math.cos(angle) * from,
                    between(0.2, 1.2),
                    y + Math.sin(angle) * from,
                ],
                velocity: [Math.cos(angle) * out, between(4.5, 8.5), Math.sin(angle) * out],
                life: between(1, 1.7),
                size: between(0.03, 0.07),
                color: rgb(Math.random() < 0.45 ? theme.hot : theme.main, between(2.2, 4.5)),
                drag: 1.3,
                gravity: 6.5,
                stretch: 0.05,
                delay: between(0, 0.25),
            });
        }
        stage.flash(effect, 70, 1.1, 9, 2);
        stage.wave(effect, radius * 1.2);

        // They open up like the fountain does.
        const drawStars = createRisingStars(stage, layStars, {
            ...{ theme, seed, count: 3, turns: 1.1, takes: 0.7 },
            ...{ from: 0.4, to: radius * 0.8, height: 2.4 },
        });
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        return ({ position: now, progress }, seconds) => {
            drawStars(now, seconds);
            const left = 1 - progress;
            const spin = seed + stage.clock * 1.6;
            const size = radius * (0.5 + 0.5 * easeOut(Math.min(1, progress * 3)));
            stage.sigils.add([now.x, now.y, size, spin], [3, spin, 1.4 * left, 0], hot, main);
            stage.rings.add([now.x, now.y, radius * 1.4, 0], [progress, seed, 1.6, 0], hot, main);
            stage.glows.add([now.x, CHEST, now.y, 3.2 * left], rgb(theme.main, 1.3 * left ** 2, 1));
        };
    };
