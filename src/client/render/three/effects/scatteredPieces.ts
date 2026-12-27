import type { EffectView } from '../../renderer.ts';
import { COASTING } from '../../renderer.ts';
import type { Flying, Look } from '../looks/elementLook.ts';
import { between, TAU } from '../stage.ts';

/** How much the air slows a piece down. */
const DRAG = 2.4;
/** Seconds between the steps in which the length of a way is measured. */
const STEP = 0.05;
/** Metres in which a trail comes in. A piece begins that far along, as it is at its brightest where it bursts out. */
const HEAD_START = 1;
/** Metres in which a trail thins out at the end of its range, so that it does before the piece is gone. */
const THINNING = COASTING + 0.4;

interface Scatter {
    /** Where it bursts, in metres above the ground. */
    height: number;
    count: number;
    /** How far they get, in metres. */
    reach: readonly [low: number, high: number];
    /** How far up or down they set off, in radians. */
    pitch: readonly [low: number, high: number];
    seed: number;
    share: number;
}

/**
 * Small pieces of what something is made of, which burst out all around and fizzle out in the air, each with its own
 * trail. Whether they rise, sink or fly straight on is up to what they are, see `Look.pull`. Returns how to draw them.
 */
export function scatterPieces(
    look: Look,
    { position, theme }: Pick<EffectView, 'position' | 'theme'>,
    { height, count, reach, pitch, seed, share }: Scatter,
) {
    const pieces = Array.from({ length: count }, (_, index) => {
        const life = between(0.4, 0.95);
        const yaw = seed + ((index + between(-0.45, 0.45)) / count) * TAU;
        const up = between(...pitch);
        const speed = (between(...reach) * DRAG) / (1 - Math.exp(-DRAG * life));
        const [flat, rise] = [Math.cos(up) * speed, Math.sin(up) * speed];
        // Some hardly care.
        const pull = look.pull * between(0.2, 1.4);
        const getSpot = (time: number) => {
            const gone = (1 - Math.exp(-DRAG * time)) / DRAG;
            const away = 0.15 + flat * gone;
            return {
                at: [
                    position.x + Math.cos(yaw) * away,
                    Math.max(0.06, height + rise * gone - (pull * time * time) / 2),
                    position.y + Math.sin(yaw) * away,
                ] as const,
                pitch: Math.atan2(
                    rise * Math.exp(-DRAG * time) - pull * time,
                    flat * Math.exp(-DRAG * time),
                ),
            };
        };
        let way = HEAD_START;
        for (let time = 0; time < life; time += STEP) {
            const [from, to] = [getSpot(time).at, getSpot(Math.min(life, time + STEP)).at];
            way += Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
        }
        const start = { theme, share, seed: seed + index * 2.3 };
        return {
            ...{ life, yaw, getSpot, size: between(0.6, 1.2) },
            parts: [look.body(start), look.coating(start)],
            drawTrail: look.trail({
                ...start,
                edge: Infinity,
                begins: 0,
                range: Math.max(0.1, way - THINNING),
            }),
            ...{ flown: HEAD_START, last: getSpot(0).at },
        };
    });
    let age = 0;
    return (seconds: number): void => {
        age += seconds;
        for (const piece of pieces) {
            const { life, yaw, size, last, parts } = piece;
            const isFlying = age < life;
            const { at, pitch: points } = piece.getSpot(Math.min(age, life));
            piece.flown += Math.hypot(at[0] - last[0], at[1] - last[1], at[2] - last[2]);
            piece.last = at;
            // It burns down, all the way to nothing.
            const left = isFlying ? 1 - (age / life) ** 2 : 0;
            const flying: Flying = {
                ...{ at, yaw, pitch: points, flown: piece.flown },
                length: 0.42 * size * (0.4 + 0.6 * left),
                thick: 0.055 * size * (0.3 + 0.7 * left),
                shown: Math.min(1, age / 0.04) * left,
                isLaying: isFlying,
            };
            piece.drawTrail(flying, isFlying ? seconds * left : 0);
            if (flying.shown > 0) for (const draw of parts) draw(flying, seconds);
        }
    };
}
