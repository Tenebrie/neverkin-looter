import type { Effect } from '../effects.ts';
import { createFlyingHearts } from '../flyingHearts.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut, TAU } from '../stage.ts';

const COUNT = 110;
/** The part of the time that the big heart takes, before it bursts. */
const BEATING = 0.28;
const HEIGHT = 2.6;

/** A big heart appears, beats twice, and bursts into many that rain down all around. */
export function createHeartBurst(stage: Stage): Effect {
    const hearts = stage.layer(createFlyingHearts(stage.scene));

    return (effect, { seed }) => {
        const { position, radius, palette } = effect;
        const { x, y } = position;
        const sparkle = (count: number, speed: number) =>
            stage.burst('sparks', count, effect, {
                speed: [1, speed],
                up: [1, speed],
                color: () => rgb(palette.main, between(1.5, 4)),
                life: [0.6, 1.8],
                size: [0.04, 0.11],
                height: HEIGHT,
                drag: 1.6,
                gravity: 3,
                swirl: 0.6,
            });
        stage.flash(effect, 70, 1.1, 14);
        sparkle(30, 5);

        const all = Array.from({ length: COUNT }, (_, i) => ({
            angle: (i / COUNT) * TAU * 7 + between(-0.2, 0.2),
            out: radius * Math.sqrt(between(0.02, 1)),
            rise: between(1.5, 5),
            size: between(0.16, 0.5),
            sway: between(2, 5),
            lasts: between(0.7, 1),
            color: rgb(Math.random() < 0.3 ? palette.hot : palette.main, between(1, 1.8)),
        }));
        let hasBurst = false;
        return ({ progress }) => {
            if (progress < BEATING) {
                const t = progress / BEATING;
                const beat = Math.max(0, Math.sin(t * TAU * 2 - 1)) ** 4;
                const size = easeOut(Math.min(1, t * 4)) * (1.25 + 0.35 * beat + 0.3 * t);
                hearts.add([x, HEIGHT + 0.4 * t, y, size], rgb(palette.main, 1.2 + 0.8 * beat));
                return;
            }
            if (!hasBurst) {
                hasBurst = true;
                stage.flash(effect, 150, 1.2, 18);
                stage.shake(effect, 0.45);
                stage.wave(effect, radius);
                sparkle(110, 13);
            }
            const t = (progress - BEATING) / (1 - BEATING);
            const [hot, main] = [rgb(palette.hot, 1.2), rgb(palette.main)];
            stage.rings.add(
                [x, y, radius * 1.1, 0],
                [Math.min(1, t * 2.2), seed, 1.2, 0],
                hot,
                main,
            );
            for (const { angle, out, rise, size, sway, lasts, color } of all) {
                const age = t / lasts;
                if (age >= 1) continue;
                // Thrown out quickly, and then they sink like leaves.
                const thrown = easeOut(Math.min(1, age * 2.5));
                const swing = Math.sin(t * sway * 3 + angle) * 0.4 * age;
                const height = HEIGHT + rise * thrown - (HEIGHT + rise - 0.3) * age ** 2;
                hearts.add(
                    [
                        x + Math.cos(angle) * out * thrown + swing,
                        height,
                        y + Math.sin(angle) * out * thrown,
                        size * Math.min(1, age * 12) * (1 - age ** 5),
                    ],
                    color,
                );
            }
        };
    };
}
