import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut } from '../stage.ts';

/** On each side of the body. */
const GUSTS = 3;
/** Each is laid as so many short pieces, which overlap. */
const PIECES = 7;
/** How much of its way a gust is long. */
const LENGTH = 0.42;

/**
 * A hit slides off: gusts of wind part in front of someone, go round both of their sides and close again behind them.
 * `radius` is how far out they go, and `facing` which way the hit went.
 */
export const createEvade =
    (stage: Stage): Effect =>
    (effect, { share }) => {
        const { theme, height = 1.8 } = effect;
        const gusts = [-1, 1].flatMap((side) =>
            Array.from({ length: GUSTS }, (_, index) => ({
                side,
                level: height * (0.28 + 0.24 * index) + between(-0.06, 0.06),
                out: between(0.85, 1.15),
                delay: between(0, 0.18),
                thick: between(0.035, 0.07),
            })),
        );
        stage.burst('sparks', Math.ceil(9 * share), effect, {
            speed: [1, 3.5],
            up: [0, 1],
            color: () => rgb(theme.hot, between(0.8, 1.8)),
            life: [0.2, 0.45],
            size: [0.02, 0.04],
            from: effect.radius,
            height: height * 0.5,
            drag: 3,
            swirl: 1.2,
        });
        const [hot, main] = [rgb(theme.hot, 1.2), rgb(theme.main, 0.9)];
        return ({ progress, position, radius, facing }) => {
            for (const { side, level, out, delay, thick } of gusts) {
                const age = (progress - delay) / (1 - delay);
                if (age <= 0) continue;
                /** From well before them to well behind, widest beside them. */
                const place = (part: number) => {
                    const along = (part * 2 - 1) * radius * 2.1;
                    const aside = side * radius * out * (0.25 + 0.75 * Math.sin(part * Math.PI));
                    const [ahead, across] = [Math.cos(facing), Math.sin(facing)];
                    return [
                        position.x + ahead * along - across * aside,
                        level,
                        position.y + across * along + ahead * aside,
                    ] as const;
                };
                const head = easeOut(age) * (1 + LENGTH);
                const shown = Math.min(1, age * 6) * (1 - age) * 1.3 * Math.min(1, share);
                for (let index = 0; index < PIECES; index++) {
                    const from = head - LENGTH * (1 - index / PIECES);
                    const to = from + (LENGTH / PIECES) * 1.9;
                    if (from < 0 || to > 1) continue;
                    const there = shown * ((index + 1) / PIECES);
                    stage.blurs.add([...place(from), thick], [...place(to), there], hot, main);
                }
            }
        };
    };
