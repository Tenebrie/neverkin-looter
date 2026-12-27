import type { Vec2 } from '../../../sim/world.ts';
import type { Theme } from '../renderer.ts';
import { rgb } from './instances.ts';
import type { StarTrails } from './starTrails.ts';
import type { Stage } from './stage.ts';
import { between, easeOut, TAU } from './stage.ts';

interface Rise {
    theme: Theme;
    seed: number;
    /** How many of them there are, evenly around. */
    count: number;
    /** How far out they set off and how far out they end, in metres. */
    from: number;
    to: number;
    height: number;
    /** Seconds until they are at the top. Their trails take another one to fade. */
    takes: number;
    /** How often each goes around. */
    turns: number;
}

/**
 * Lights that spiral up around someone, each with a trail of stars. Call what it returns in every frame with where they
 * are. The trails stay where they were laid.
 */
export function createRisingStars(
    stage: Stage,
    layStars: StarTrails,
    { theme, seed, count, from, to, height, takes, turns }: Rise,
) {
    const lights = Array.from({ length: count }, (_, index) => ({
        angle: seed + ((index + between(-0.12, 0.12)) / count) * TAU,
        late: between(0, 0.15) * takes,
        tall: height * between(0.75, 1.1),
        draw: layStars({ theme, seed: seed + index * 2.3 }),
    }));
    let age = 0;
    return ({ x, y }: Vec2, seconds: number): void => {
        age += seconds;
        for (const { angle, late, tall, draw } of lights) {
            const part = (age - late) / takes;
            if (part < 0 || part >= 1) {
                draw(undefined, seconds);
                continue;
            }
            const heading = angle + easeOut(part) * turns * TAU;
            const out = from + (to - from) * part ** 1.5;
            const at = [
                x + Math.cos(heading) * out,
                0.15 + tall * part ** 1.25,
                y + Math.sin(heading) * out,
            ] as const;
            draw(at, seconds);
            const light = Math.min(1, part * 6) * Math.min(1, (1 - part) * 4);
            stage.glows.add([...at, 0.45], rgb(theme.main, 0.8 * light));
            stage.glows.add([...at, 0.13], rgb(theme.hot, 2.4 * light));
        }
    };
}
