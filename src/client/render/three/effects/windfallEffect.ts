import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, TAU } from '../stage.ts';

/**
 * Something valuable lands: a ring runs out over the ground, and sparks fountain up and drift down
 * around it. Small, so that it reads as a reward and not as an attack.
 */
export const createWindfall =
    (stage: Stage): Effect =>
    (effect, { seed, share }) => {
        const { position, radius, theme } = effect;
        const { x, y } = position;
        for (let i = 0; i < Math.round(46 * share); i++) {
            const angle = Math.random() * TAU;
            const out = between(0.6, 2.2);
            stage.particles.emit('sparks', {
                position: [
                    x + Math.cos(angle) * 0.15,
                    between(0.1, 0.4),
                    y + Math.sin(angle) * 0.15,
                ],
                velocity: [Math.cos(angle) * out, between(3.2, 5.6), Math.sin(angle) * out],
                life: between(0.7, 1.2),
                size: between(0.03, 0.06),
                color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(2, 4)),
                drag: 1.6,
                gravity: 7,
                stretch: 0.04,
                delay: between(0, 0.12),
            });
        }
        stage.flash(effect, 30, 0.6, 7, 1.5);

        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        // The ring runs out by itself as it goes.
        return ({ progress }) =>
            stage.rings.add([x, y, radius, 0], [progress, seed, 1.2, 0], hot, main);
    };
