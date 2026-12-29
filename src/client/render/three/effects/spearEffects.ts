import { hitFeel } from '../../../hitFeel.ts';
import { rgb } from '../instances.ts';
import type { Effect, FlyingEffect } from '../effects.ts';
import { getBodyLeft, getEmission, getLightLeft } from '../flightEnds.ts';
import type { Flying } from '../looks/elementLook.ts';
import { FADE_IN, getPointAlong } from '../looks/elementLook.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import { WEIGHTS } from '../strikeWeights.ts';
import { TRACE } from '../sweptFloor.ts';

const HEIGHT = 1.75;
const LENGTH = 2.4;

/** `thick` is that of the streak. One that weighs as much as something charged also shakes the camera. */
interface ThrustStyle {
    sparks: number;
    thick: number;
    /** How heavy it is, see `strikeWeights.ts`. */
    weight: number;
}
export const jab: ThrustStyle = { sparks: 7, thick: 0.07, weight: WEIGHTS.flying };
export const lunge: ThrustStyle = { sparks: 18, thick: 0.13, weight: WEIGHTS.charged };

/** How much of its time the streak takes to get all the way out. */
const OUT = 0.3;
/** How far back along the weapon it begins, so that it belongs to it: a part of its length, and at most in metres. */
const BACK = { part: 0.4, most: 0.7 };

/**
 * What a weapon leaves in the air as it pokes at someone: a streak that goes on from where it ends, whichever
 * weapon it is and wherever it points, out to where it hits. It stays with the weapon.
 */
export const createThrust =
    (stage: Stage, looks: Looks, { sparks, thick, weight }: ThrustStyle): Effect =>
    (effect, { seed, share }) => {
        const look = getLook(looks, effect.look);
        const { position, facing, radius, theme, aim } = effect;
        // Plain light is what the streak is made of anyway.
        const coat = effect.look && look.coating({ theme, seed, share });
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        // At whoever is in its way, or else shortly before its end.
        const far = aim ? Math.min(aim.away, radius) : radius * 0.9;
        const reached = { x: position.x + x * far, y: position.y + z * far };
        const ground = touchGround(stage, looks, effect);
        const end = stage.watchWeaponEnd()(effect)?.tip;
        const { x: startsAt, y: startsAtY } = position;
        const reach = end ? Math.hypot(end.x - startsAt, end.z - startsAtY) : radius * 0.5;
        const swept = {
            ...{
                x: startsAt,
                y: startsAtY,
                facing,
                radius,
                way: 'ahead' as const,
                // A punch goes as wide as a slice, and a thrust along a lane.
                ...(effect.width === undefined ? { arc: effect.arc } : { width: effect.width }),
            },
            weapon: { reach: Math.min(radius * 0.8, reach), height: end?.y ?? HEIGHT, passed: 1 },
            ...{ theme, seed, strength: 0.55 + 0.45 * share },
        };
        look.swept.air(swept);
        look.swept.trace({ ...swept, strength: swept.strength * TRACE });
        look.lash?.({
            ...swept,
            isHeavy: weight >= WEIGHTS.charged,
            ...(effect.follows !== undefined && { follows: effect.follows }),
        });
        if (weight >= WEIGHTS.charged)
            ground.leave('burst', {
                ...{ x: reached.x, y: reached.y, angle: facing, seed },
                ...{ radius: 1.1, weight: weight * share * 0.6 },
            });
        const findEnd = stage.watchWeaponEnd();
        const met = aim && stage.findLevel(aim.at, effect.user);
        const from = met ?? findEnd(effect)?.tip.y ?? HEIGHT;
        if (weight >= WEIGHTS.charged) {
            stage.shake(effect, hitFeel.heavy.shake.value);
            stage.flash({ theme, position: reached }, 30, 0.2, 8);
        }
        stage.burst(
            (spark) => look.spark(theme, spark),
            sparks,
            { position: reached, facing },
            {
                speed: [3, 9],
                up: [-0.5, 2],
                color: () => rgb(theme.main, between(1.2, 3)),
                life: [0.12, 0.3],
                size: [0.025, 0.05],
                spread: 0.7,
                height: from,
                drag: 5,
                stretch: 0.04,
            },
        );
        return (now, seconds) => {
            const end = findEnd(now);
            const { x: startX, z: startZ } = end?.tip ?? {
                x: now.position.x + x * radius * 0.6,
                z: now.position.y + z * radius * 0.6,
            };
            const height = end?.tip.y ?? HEIGHT;
            // A weapon that points elsewhere by now, such as on its way back, has nothing more to leave.
            const along = end?.along ?? { x, y: 0, z };
            const straight = Math.max(0, along.x * x + along.z * z);
            // Up to where the attack ends, however far its user has dashed along it.
            const gone = (startX - startsAt) * x + (startZ - startsAtY) * z;
            const left = Math.max(0.35, radius - gone);
            const { progress } = now;
            const out = Math.min(1, progress / OUT);
            const fading = Math.min(1, Math.max(0, (progress - OUT * 0.5) / 0.5));
            const strength = straight ** 4 * (1 - fading);
            if (strength <= 0.01) return;
            // Its tail stays at the weapon while its head shoots out, and then follows it.
            const head = left * (0.35 + 0.65 * out);
            const back = Math.min(BACK.most, (end?.length ?? 0) * BACK.part);
            const tail = -back + (back + left) * fading;
            const length = Math.max(0.2, head - tail);
            const middle = tail + length / 2;
            const at = [
                startX + along.x * middle,
                height + along.y * middle,
                startZ + along.z * middle,
            ] as const;
            const [yaw, pitch] = [Math.atan2(along.z, along.x), Math.asin(along.y)];
            const point = (ahead: number) =>
                [
                    at[0] + along.x * ahead,
                    at[1] + along.y * ahead,
                    at[2] + along.z * ahead,
                ] as const;
            stage.lights.add(
                [...point(length / 2), 0],
                [...point(-length / 2), thick * 1.3],
                [1.8 * strength * look.bright, 1, 0, 0],
                hot,
                main,
            );
            const flying = {
                at,
                yaw,
                pitch,
                length,
                thick: thick * strength,
                flown: out * left,
                shown: 1,
                isLaying: false,
            };
            coat?.(flying, seconds);
            const [tipX, , tipZ] = point(length / 2);
            ground.shine(tipX, tipZ, 1.6 + weight, strength * weight * 1.2 * share);
            stage.glows.add([startX, height, startZ, 0.45], rgb(theme.hot, strength * thick * 9));
        };
    };

/** How far the blade reaches back from the tip, and half its width, in metres. */
const BLADE = { length: 0.75, half: 0.2 };
/** Half the width of the light that the shaft is. */
const SHAFT = 0.085;

/**
 * A spear of light that flies straight through everyone: a slim shaft that dissolves backwards, and a blade as narrow as a
 * leaf. What it leaves behind is up to what it is made of.
 */
export const createSpearThrow =
    (stage: Stage, looks: Looks): FlyingEffect =>
    (effect, { seed, share, getLevel }) => {
        const { facing, radius, theme } = effect;
        const look = getLook(looks, effect.look);
        const start = { theme, seed, share };
        const ground = touchGround(stage, looks, effect);
        const drawCoating = look.coating(start);
        const reach = radius - 1.2;
        const drawTrail = look.trail({ ...start, range: reach, edge: Infinity });
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        return ({ part, ended }, { position }, seconds) => {
            const flown = reach * part;
            const middle = 0.4 + flown;
            const left = getBodyLeft(ended);
            const flying: Flying = {
                at: [position.x + x * middle, getLevel(middle, HEIGHT), position.y + z * middle],
                ...{
                    yaw: facing,
                    pitch: 0,
                    length: LENGTH,
                    thick: 0.1,
                    flown,
                },
                shown: Math.min(1, 0.35 + flown / FADE_IN) * left,
                isLaying: getEmission(ended) > 0,
            };
            drawTrail(flying, seconds);
            const [gx, , gz] = flying.at;
            const light = Math.min(1, flown / FADE_IN) * getLightLeft(ended) * share;
            ground.shine(gx, gz, 2.4, 0.6 * light);
            if (flying.shown <= 0) return;
            // Around the blade, whose light and its own are then one.
            const blade = getPointAlong(flying, LENGTH / 2 - 0.5);
            drawCoating({ ...flying, at: blade, length: 1 }, seconds);
            const tip = [...getPointAlong(flying, LENGTH / 2), 0] as const;
            const draw = (back: number, half: number, bright: number) =>
                stage.lights.add(
                    tip,
                    [...getPointAlong(flying, LENGTH / 2 - back), half],
                    [bright * flying.shown, 1, 0, 0],
                    ...[hot, main],
                );
            draw(LENGTH, SHAFT, 2.2);
            draw(BLADE.length, BLADE.half, 1.7);
        };
    };
