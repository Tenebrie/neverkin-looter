import { hitFeel } from '../../../hitFeel.ts';
import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut } from '../stage.ts';
import type { SweptArea } from '../sweptAreas.ts';
import { TRACE } from '../sweptFloor.ts';
import { findMuzzle, isAllAround, placeAhead } from './shotEffect.ts';

/** What one barrel does, and what both do at once. `push` is how far ahead of the muzzle the air is pushed, in metres. */
const BLASTS = {
    light: {
        ...{ push: 1.5, strength: 0.8, light: 34, lights: 6 },
        ...{ sparks: 16, fast: 12, smoke: 11, puff: 0.3, lasts: 1.5 },
        ...{ tongues: [0], long: 1.3, thick: 0.19, weight: 0.5 },
    },
    heavy: {
        ...{ push: 2.5, strength: 1, light: 85, lights: 10 },
        ...{ sparks: 30, fast: 16, smoke: 18, puff: 0.4, lasts: 2.2 },
        ...{ tongues: [-0.13, 0.13], long: 2.3, thick: 0.27, weight: 1 },
    },
} as const;
/** The part of its time in which the blast itself is over. The rest is what it leaves. */
const BLOWS = 0.42;
/** How much wider the air is pushed than the pellets fly, in radians. */
const WIDER = 0.35;
/** How much of that is traced on the floor. */
const TRACED = { push: 0.6, strength: 0.6 };
/** How far back the muzzle is by the time that the blast is seen, as it kicks, in metres. */
const KICKS = 0.25;
/** Of smoke, whatever is fired. What it is made of only tints it. */
const SMOKE = [0.2, 0.2, 0.22] as const;
const TINT = 0.26;

/**
 * What many pellets leave a weapon with, once for all of them: a tongue from each barrel, a push of air over the cone that they
 * fly in, sparks, and smoke that is thrown out, stops and hangs there.
 */
export const createMuzzle =
    (stage: Stage, looks: Looks): Effect =>
    (effect, { seed, share }) => {
        const { theme, facing, arc, position } = effect;
        const look = getLook(looks, effect.look);
        const kind = effect.isHeavy ? 'heavy' : 'light';
        const blast = BLASTS[kind];
        const { ahead, high, aside } = findMuzzle(stage, effect);
        const ending = placeAhead(effect, ahead);
        const at = { x: ending.x + aside.x, y: ending.y + aside.y };
        const isAround = isAllAround(effect);
        const from = { position: isAround ? position : at, facing };
        const spread = isAround ? Math.PI * 2 : arc + WIDER;

        stage.flash({ theme, position: from.position }, blast.light * share, 0.14, blast.lights);
        stage.shake(effect, hitFeel[kind].shake.value * share);
        if (effect.isHeavy) stage.wave(from, blast.push * 0.85);

        // Ahead of the weapon, not of its user.
        const middle = { x: position.x + aside.x, y: position.y + aside.y };
        const ground = { ...middle, facing, radius: ahead + blast.push, theme, seed };
        const strength = blast.strength * (0.5 + 0.5 * share);
        const pushed: SweptArea = isAround
            ? {
                  ...{ ...ground, way: 'out', strength },
                  source: { behind: 0, apart: 0, height: high, straight: 0 },
              }
            : {
                  ...{ ...ground, arc: spread, way: 'ahead', strength },
                  weapon: { reach: ahead, height: high, passed: 1 },
              };
        look.swept.air(pushed);
        // Only what is just ahead, as nothing but air gets down there.
        look.swept.trace({
            ...{ ...pushed, radius: ahead + blast.push * TRACED.push },
            strength: strength * TRACE * TRACED.strength,
        });

        stage.burst((spark) => look.spark(theme, spark), Math.ceil(blast.sparks * share), from, {
            ...{ speed: [2, blast.fast], up: [-0.6, 2.2], life: [0.12, 0.34], size: [0.02, 0.045] },
            color: () => rgb(theme.hot, between(1.4, 3)),
            ...{ spread, height: high, drag: 5, stretch: 0.045 },
        });
        const tint = rgb(theme.main, TINT);
        const [r, g, b] = [SMOKE[0] + tint[0], SMOKE[1] + tint[1], SMOKE[2] + tint[2]];
        stage.burst('smoke', Math.ceil(blast.smoke * share), from, {
            // It stops soon, and hangs where it got to.
            ...{ speed: [0.4, blast.fast * 0.75], up: [0, 0.5], drag: 6, gravity: -0.12 },
            ...{ life: [blast.lasts * 0.55, blast.lasts], size: [blast.puff * 0.6, blast.puff] },
            color: () => {
                const dark = between(0.7, 1);
                return [r * dark, g * dark, b * dark, 0];
            },
            ...{ spread: spread * 0.8, height: high, swirl: 0.25 },
        });

        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        const coats = blast.tongues.map((_, index) =>
            look.coating({ theme, seed: seed + index * 3, share }),
        );
        const drawFlare = touchGround(stage, looks, effect).flare(
            ...([
                from.position.x,
                from.position.y,
                ahead + blast.push,
                blast.weight * share,
            ] as const),
        );
        return ({ progress }, seconds) => {
            drawFlare(seconds);
            const gone = Math.min(1, progress / BLOWS);
            const left = (1 - gone) ** 1.5;
            if (left <= 0.01) return;
            const glow = blast.thick * (isAround ? 7 : 4.5);
            stage.glows.add(
                [from.position.x, high, from.position.y, glow * (0.6 + 0.4 * easeOut(gone))],
                rgb(theme.hot, 0.9 * left * share),
            );
            if (isAround) return;
            // It shoots out at once, and then lets go of the muzzle.
            const front = blast.long * (0.45 + 0.55 * easeOut(gone));
            const back = front * 0.6 * gone - KICKS;
            const length = front - back;
            for (const [index, side] of blast.tongues.entries()) {
                const wide = side * (1 + 1.6 * easeOut(gone));
                const place = (far: number, aside: number) =>
                    [at.x + x * far - z * aside, high, at.y + z * far + x * aside] as const;
                stage.lights.add(
                    [...place(front, wide), 0],
                    [...place(back, side), blast.thick * (0.5 + 0.5 * left)],
                    [1.9 * left * look.bright, 0.35, 0, 0],
                    ...[hot, main],
                );
                coats[index]?.(
                    {
                        ...{ at: place((front + back) / 2, (wide + side) / 2), length },
                        ...{ yaw: facing + Math.atan2(wide - side, length), pitch: 0 },
                        ...{ thick: blast.thick * left, flown: front, shown: left },
                        isLaying: false,
                    },
                    seconds,
                );
            }
        };
    };
