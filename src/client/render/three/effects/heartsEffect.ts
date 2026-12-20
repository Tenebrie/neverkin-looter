import type { Effect } from '../effects.ts';
import { createFlyingHearts } from '../flyingHearts.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, TAU } from '../stage.ts';

const COUNT = 14;

/** Hearts that float up and sway. */
export function createHearts(stage: Stage): Effect {
    const hearts = stage.layer(createFlyingHearts(stage.scene));

    return (effect) => {
        const { position, radius, palette } = effect;
        stage.flash(effect, 40, 0.8, 9);
        const all = Array.from({ length: COUNT }, (_, i) => ({
            angle: (i / COUNT) * TAU + between(-0.2, 0.2),
            out: radius * between(0.5, 1.15),
            size: between(0.16, 0.36),
            rise: between(2, 4.2),
            delay: between(0, 0.35),
            color: rgb(Math.random() < 0.3 ? palette.hot : palette.main, between(1, 1.7)),
        }));
        return ({ progress }) => {
            for (const { angle, out, size, rise, delay, color } of all) {
                const t = (progress - delay) / (1 - delay);
                if (t <= 0) continue;
                const sway = Math.sin(t * 7 + angle * 3) * 0.2;
                const grown = Math.min(1, t * 6) * (1 - t ** 4);
                hearts.add(
                    [
                        position.x + Math.cos(angle) * out + sway,
                        1.2 + rise * t,
                        position.y + Math.sin(angle) * out,
                        size * grown,
                    ],
                    color,
                );
            }
        };
    };
}
