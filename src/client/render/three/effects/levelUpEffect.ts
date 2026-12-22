import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut, TAU } from '../stage.ts';

/** How tall the column of light is, and how many glows it is made of. */
const HEIGHT = 5.5;
const PARTS = 9;

/**
 * Someone grew: light bursts out along the ground and a column of it rises around them, with sparks
 * circling up inside. It moves along with them, and lights up the friends around.
 */
export const createLevelUp =
    (stage: Stage): Effect =>
    (effect, { seed, share }) => {
        const { position, radius, theme } = effect;
        const { x, y } = position;
        for (let i = 0; i < Math.round(130 * share); i++) {
            const angle = Math.random() * TAU;
            const out = radius * between(0.2, 0.55);
            stage.particles.emit('sparks', {
                position: [x + Math.cos(angle) * out, between(0, 0.6), y + Math.sin(angle) * out],
                velocity: [-Math.sin(angle) * 1.6, between(2.5, 6.5), Math.cos(angle) * 1.6],
                life: between(0.8, 1.5),
                size: between(0.03, 0.08),
                color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(2, 4.5)),
                drag: 1.1,
                stretch: 0.05,
                swirl: 1.4,
                delay: between(0, 0.5),
            });
        }
        // Out along the ground, away from them.
        stage.burst(
            'sparks',
            Math.round(60 * share),
            { position, facing: 0 },
            {
                speed: [6, 11],
                up: [0.2, 1.4],
                color: () => rgb(theme.main, between(2, 4)),
                life: [0.35, 0.7],
                size: [0.03, 0.07],
                from: 0.4,
                drag: 3.5,
                stretch: 0.06,
            },
        );
        stage.flash(effect, 110, 1.3, 13);
        stage.wave(effect, radius * 1.6);

        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        return ({ position: now, progress }) => {
            const left = 1 - progress;
            const rise = easeOut(Math.min(1, progress * 3.5));
            for (let i = 0; i < PARTS; i++) {
                const along = (i + 0.5) / PARTS;
                const size = 1.5 * left * (1 - along * 0.6);
                const bright = 0.75 * left ** 2 * (1 - along * 0.8);
                stage.glows.add(
                    [now.x, HEIGHT * along * rise, now.y, size],
                    rgb(theme.main, bright, 1),
                );
            }
            const spin = seed + stage.clock * 1.8;
            stage.sigils.add(
                [now.x, now.y, radius * rise, spin],
                [3, spin, 1.5 * left, 0],
                hot,
                main,
            );
            stage.rings.add([now.x, now.y, radius * 1.7, 0], [progress, seed, 1.8, 0], hot, main);
        };
    };
