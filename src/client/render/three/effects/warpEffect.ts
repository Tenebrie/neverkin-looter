import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import { createRisingStars } from '../risingStars.ts';
import type { StarTrails } from '../starTrails.ts';
import type { Stage } from '../stage.ts';
import { between, TAU } from '../stage.ts';

/** How tall the light is, and how many glows it is made of. */
const HEIGHT = 4.5;
const PARTS = 16;
/** Seconds that the light hides whoever comes or goes. */
const LIGHT_SECONDS = 0.7;

/** Light that hides someone and narrows to a thread, while stars wind up around it, closer and closer. */
export const createWarp =
    (stage: Stage, layStars: StarTrails): Effect =>
    (effect, { seed, share }) => {
        const { position, radius, theme } = effect;
        const { x, y } = position;
        for (let i = 0; i < Math.round(60 * share); i++) {
            const angle = Math.random() * TAU;
            const out = radius * between(0.3, 1.1);
            stage.particles.emit('sparks', {
                position: [x + Math.cos(angle) * out, between(0, 1), y + Math.sin(angle) * out],
                velocity: [-Math.sin(angle) * 2, between(2, 7), Math.cos(angle) * 2],
                life: between(0.5, 1.2),
                size: between(0.02, 0.05),
                color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.6, 4)),
                ...{ drag: 1.6, swirl: 0.9, delay: between(0, 0.25) },
            });
        }
        stage.flash(effect, 110 * share, 0.6, 12);
        stage.wave(effect, 2.5);

        const drawStars = createRisingStars(stage, layStars, {
            ...{ theme, seed, count: 3, turns: 1.6, takes: 0.55 },
            ...{ from: radius * 1.1, to: radius * 0.15, height: HEIGHT * 0.85 },
        });
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        let age = 0;
        return (_, seconds) => {
            age += seconds;
            drawStars(position, seconds);
            const part = Math.min(1, age / LIGHT_SECONDS);
            stage.rings.add([x, y, radius * 3, 0], [part, seed, 1.1 * share, 0], hot, main);
            const left = 1 - part;
            if (left <= 0) return;
            for (let i = 0; i < PARTS; i++) {
                const up = (i + 0.5) / PARTS;
                // The top of it goes first.
                const light = left ** 1.5 * (1 - up) ** 0.7 * share;
                // Never so thin that there are gaps between them.
                const wide = Math.max(0.62, radius * (0.35 + 1.25 * left ** 1.5) * (1 - up * 0.5));
                stage.glows.add([x, 0.2 + HEIGHT * up, y, wide], rgb(theme.main, 0.5 * light));
                stage.glows.add(
                    [x, 0.2 + HEIGHT * up, y, wide * 0.45],
                    rgb(theme.hot, 0.6 * light),
                );
            }
        };
    };
