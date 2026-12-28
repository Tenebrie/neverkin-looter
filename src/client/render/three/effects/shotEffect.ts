import type { FlyingEffect } from '../effects.ts';
import { SHOT_GIRTH } from '../../renderer.ts';
import { rgb } from '../instances.ts';
import type { Flying, Look } from '../looks/elementLook.ts';
import { FADE_IN, getPointAlong, getPower } from '../looks/elementLook.ts';
import { getBodyLeft, getBurst, getEmission, getLightLeft } from '../flightEnds.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import { WEIGHTS } from '../strikeWeights.ts';

/**
 * Something shot from a weapon: a flash where it leaves, and what flies on, which looks like what it is made of but for
 * the parts of its `own`. Those of a fan share one flash between them. One with an `edge` lights up there, and flies on
 * brighter and thicker. It lights the ground on its way, and a heavy one also everyone beside it.
 */
export const createShot =
    (stage: Stage, looks: Looks, own?: (look: Look) => Partial<Look>): FlyingEffect =>
    (effect, { seed, share, getLevel }) => {
        const { position, facing, radius, theme, height = 1.8, edge = Infinity } = effect;
        const { isHeavy = false } = effect;
        const usual = getLook(looks, effect.look);
        const look = getLook(looks, effect.look, own?.(usual));
        const start = { theme, seed, share };
        const bodyParts = [look.body(start), look.coating(start)];
        // One of so many, as `share` goes by the root of that.
        const part = share ** 2;
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        // Where a weapon ends that is held out ahead.
        const [ahead, high] = [height * 0.5, height * 0.7];
        const drawTrail = look.trail({
            ...start,
            range: radius - ahead,
            edge: radius * edge - ahead,
        });
        const ground = touchGround(stage, looks, effect);
        const muzzle = { x: position.x + x * ahead, y: position.y + z * ahead };
        stage.flash({ theme, position: muzzle }, 14 * part, 0.1, 5);
        stage.burst(
            'sparks',
            Math.ceil(9 * part),
            { position: muzzle, facing },
            {
                speed: [3, 10],
                up: [-0.6, 1.6],
                color: () => rgb(theme.hot, between(1.2, 2.6)),
                life: [0.08, 0.2],
                size: [0.02, 0.045],
                spread: 0.8,
                height: high,
                drag: 6,
                stretch: 0.05,
            },
        );
        return ({ part: progress, drift, ended }, { position: from }, seconds) => {
            const out = Math.max(ahead, radius * progress);
            // It flares up as it charges, and settles above what it was.
            const flare = progress >= edge ? Math.max(0, 1 - (progress - edge) / 0.15) : undefined;
            const flown = out - ahead;
            // By how far it is, not by how long it has flown, or it would sink before it sets off.
            const sinks = Math.min(1, flown / (radius - ahead));
            const level = getLevel(out, high + (Math.min(high, 1.2) - high) * sinks);
            const length = flare === undefined ? 0.9 : 1.3;
            // Its tip is as far ahead as it hits, and the rest of it behind that.
            const middle = Math.max(ahead, out + SHOT_GIRTH - length / 2);
            const flying: Flying = {
                at: [from.x + x * middle, level, from.y + z * middle],
                ...{ yaw: facing + (drift?.turn ?? 0), pitch: 0, flown },
                shown: Math.min(1, flown / FADE_IN) * getBodyLeft(ended),
                ...(flare === undefined
                    ? { length, thick: 0.09 }
                    : { length, thick: 0.15 + 0.1 * flare, flare }),
                isLaying: getEmission(ended) > 0,
            };
            if (progress < 0.18 && !ended) {
                const left = 1 - progress / 0.18;
                stage.glows.add(
                    [muzzle.x, high, muzzle.y, 0.9 * left],
                    rgb(theme.hot, left * part),
                );
            }
            drawTrail(flying, seconds);
            if (flying.shown > 0) for (const draw of bodyParts) draw(flying, seconds);
            const isStrong = isHeavy || flare !== undefined;
            const light =
                (isStrong ? WEIGHTS.charged : WEIGHTS.flying) *
                getPower(flying) *
                Math.min(1, flown / FADE_IN) *
                getLightLeft(ended) *
                share;
            if (isStrong) ground.shineAround(flying.at, 2.9, light);
            else ground.shine(flying.at[0], flying.at[2], 2, light);
            const burst = getBurst(ended);
            if (burst > 0 && ended) {
                // Where it hit, even if it was seen further on, and on this side, so that the body it hit doesn’t hide it.
                const back = Math.max(ahead, radius * ended.part) - middle;
                stage.glows.add(
                    [...getPointAlong(flying, back - 0.3), 1.15 - 0.55 * burst],
                    rgb(theme.hot, 2 * burst * share * look.bright),
                );
            }
        };
    };
