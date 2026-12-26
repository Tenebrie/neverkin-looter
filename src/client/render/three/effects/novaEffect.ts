import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { StarTrails } from '../starTrails.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, TAU } from '../stage.ts';

/** Seconds that the lights take to the middle, and how much later the last one sets off. */
const GATHERING = { shortest: 0.42, longest: 0.6, late: 0.12 };
/** How far around they go on their way, in turns. */
const TURNS = { least: 0.55, most: 0.95 };

/** Lights that wake all around and are drawn into the middle, each in a spiral of its own, where they become one. */
export const createNova =
    (stage: Stage, layStars: StarTrails): Effect =>
    (effect, { seed }) => {
        const { position, radius, theme } = effect;
        const { x, y } = position;
        const count = Math.round(4 + radius * 1.5);
        const lights = Array.from({ length: count }, (_, index) => ({
            angle: seed + ((index + between(-0.3, 0.3)) / count) * TAU,
            out: radius * between(0.8, 1.15),
            turns: between(TURNS.least, TURNS.most) * TAU,
            low: between(0.15, 0.9),
            starts: between(0, GATHERING.late),
            takes: between(GATHERING.shortest, GATHERING.longest),
            draw: layStars({ theme, seed: seed + index * 1.7 }),
        }));
        const arrives = GATHERING.late + GATHERING.shortest;
        stage.flash(effect, 45, 0.35, 11);
        let age = 0;
        let isGathered = false;

        return (_, seconds) => {
            age += seconds;
            for (const { angle, out, turns, low, starts, takes, draw } of lights) {
                const part = (age - starts) / takes;
                if (part < 0 || part >= 1) {
                    draw(undefined, seconds);
                    continue;
                }
                // Slow at first, and then ever faster.
                const drawn = part ** 1.7;
                const away = out * (1 - drawn);
                const heading = angle + turns * drawn;
                const at = [
                    x + Math.cos(heading) * away,
                    low + (CHEST + 0.35 - low) * drawn + Math.sin(part * Math.PI) * 0.35,
                    y + Math.sin(heading) * away,
                ] as const;
                draw(at, seconds);
                const light = Math.min(1, part * 5) * Math.min(1, (1 - part) * 6);
                stage.glows.add([...at, 0.42], rgb(theme.main, 0.9 * light));
                stage.glows.add([...at, 0.13], rgb(theme.hot, 2.6 * light));
            }
            if (!isGathered && age >= arrives) {
                isGathered = true;
                stage.flash(effect, 70, 0.45, 12);
                stage.shake(effect, 0.2);
                stage.wave(effect, radius * 1.3);
            }
            // It swells as they come in, and goes softly.
            const since = age - arrives;
            const swell = since < 0 ? Math.max(0, 1 + since / 0.25) ** 2 : Math.exp(-since * 4.5);
            if (swell > 0.01) {
                stage.glows.add([x, CHEST + 0.3, y, 1.1 + radius * 0.35], rgb(theme.main, swell));
                stage.glows.add([x, CHEST + 0.3, y, 0.55], rgb(theme.hot, 1.4 * swell));
            }
        };
    };
