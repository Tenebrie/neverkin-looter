import type { Effect } from '../effects.ts';
import type { Four } from '../instances.ts';
import { rgb } from '../instances.ts';
import { followPresence } from '../markPresence.ts';
import type { Stage } from '../stage.ts';

// Spears of light that are stuck in someone, as `createSpearThrow` throws them.

type Point = readonly [number, number, number];
/** One that is stuck: where its tip is, the way it points, and how long it is, in metres. */
interface Stuck {
    tip: Point;
    yaw: number;
    /** Below 0 if it points down. */
    pitch: number;
    length: number;
    /** Half the width of its shaft. */
    half: number;
    bright: number;
}

/** A slim shaft that dissolves towards its end, and a blade as narrow as a leaf. */
function drawSpear(
    stage: Stage,
    { tip, yaw, pitch, length, half, bright }: Stuck,
    colors: readonly [Four, Four],
): void {
    const draw = (back: number, wide: number, much: number) =>
        stage.lights.add(
            [...tip, 0],
            [
                tip[0] - Math.cos(yaw) * Math.cos(pitch) * back,
                tip[1] - Math.sin(pitch) * back,
                tip[2] - Math.sin(yaw) * Math.cos(pitch) * back,
                wide,
            ],
            [bright * much, 1, 0, 0],
            ...colors,
        );
    draw(length, half, 1.5);
    draw(length * 0.34, half * 2.1, 1.1);
}

/** Seconds that a spear takes to sink in, and how far it does, in metres. */
const SINK = { seconds: 0.12, far: 0.5 };

/** A spear stuck in the ground through whoever is held by it, leaning the way it came from. */
export const createPin =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const colors = [rgb(theme.hot), rgb(theme.main)] as const;
        const follow = followPresence(stage, SINK.seconds);
        return (effect, seconds) => {
            const { x, y } = effect.position;
            const { height = 1 } = effect;
            const { shown } = follow(effect, seconds);
            const pitch = -1.05;
            const above = effect.left === undefined ? (1 - shown) * SINK.far : 0;
            const length = Math.max(2, height * 1.25);
            drawSpear(
                stage,
                {
                    tip: [x, 0.05 + above, y],
                    ...{ yaw: seed, pitch, length, half: 0.085, bright: shown },
                },
                colors,
            );
            stage.glows.add([x, 0.1, y, 0.5], rgb(theme.main, 0.3 * shown));
        };
    };

/** How many are drawn for a mark at its strongest. */
const MOST_STUCK = 5;

/** Little spears that stick out of whoever is impaled, one for each. */
export const createStuckSpears =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const colors = [rgb(theme.hot), rgb(theme.main)] as const;
        /** How much of each there is: they come and go one at a time. */
        const there = Array.from({ length: MOST_STUCK }, () => 0);
        return ({ position, radius, height = 1, progress, left }, seconds) => {
            const count = Math.round(progress * MOST_STUCK);
            for (const [index, before] of there.entries()) {
                const step = seconds / SINK.seconds;
                const now =
                    index < count ? Math.min(1, before + step) : Math.max(0, before - step / 2);
                there[index] = now;
                if (now === 0) continue;
                // Apart from each other, and each stays where it is when another one comes.
                const yaw = seed + index * 2.4;
                const pitch = -0.35 - 0.25 * (index % 3);
                // No higher than the chest, or they would hang in the air when someone bends down.
                const up = height * (0.34 + 0.065 * ((index * 2) % 5));
                // From where it entered, its blade already deep inside.
                const back = (1 - now) * SINK.far - radius * 0.15;
                drawSpear(
                    stage,
                    {
                        tip: [
                            position.x - Math.cos(yaw) * back,
                            up + 0.35 * back,
                            position.y - Math.sin(yaw) * back,
                        ],
                        ...{ yaw, pitch, length: 0.85 + radius * 0.5, half: 0.055 },
                        bright: now * (left ?? 1),
                    },
                    colors,
                );
            }
        };
    };
