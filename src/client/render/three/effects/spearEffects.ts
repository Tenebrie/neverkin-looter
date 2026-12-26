import { rgb } from '../instances.ts';
import type { Effect, FlyingEffect } from '../effects.ts';
import { getBodyLeft, getLightLeft } from '../flightEnds.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { Stage } from '../stage.ts';
import { between, createStream } from '../stage.ts';

const HEIGHT = 1.75;
const LENGTH = 2.4;

/** `thick` is that of the streak, and `shake` how much the camera feels it. */
interface ThrustStyle {
    sparks: number;
    thick: number;
    shake: number;
}
export const jab: ThrustStyle = { sparks: 7, thick: 0.07, shake: 0 };
export const lunge: ThrustStyle = { sparks: 18, thick: 0.13, shake: 0.2 };

/** How much of its time the streak takes to get all the way out. */
const OUT = 0.3;
/** How far back along the weapon it begins, so that it belongs to it: a part of its length, and at most in metres. */
const BACK = { part: 0.4, most: 0.7 };

/**
 * What a weapon leaves in the air as it pokes at someone: a streak that goes on from where it ends, whichever
 * weapon it is and wherever it points, out to where it hits. It stays with the weapon.
 */
export const createThrust =
    (stage: Stage, looks: Looks, { sparks, thick, shake }: ThrustStyle): Effect =>
    (effect, { seed, share }) => {
        const look = getLook(looks, effect.look);
        const { position, facing, radius, theme } = effect;
        // Plain light is what the streak is made of anyway.
        const coat = effect.look && look.coating({ theme, seed, share });
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        const reached = { x: position.x + x * radius * 0.9, y: position.y + z * radius * 0.9 };
        const from = stage.getWeaponEnd(effect)?.tip.y ?? HEIGHT;
        if (shake > 0) {
            stage.shake(effect, shake);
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
            const end = stage.getWeaponEnd(now);
            const { x: startX, z: startZ } = end?.tip ?? {
                x: now.position.x + x * radius * 0.6,
                z: now.position.y + z * radius * 0.6,
            };
            const height = end?.tip.y ?? HEIGHT;
            // A weapon that points elsewhere by now, such as on its way back, has nothing more to leave.
            const along = end?.along ?? { x, y: 0, z };
            const straight = Math.max(0, along.x * x + along.z * z);
            const gone = (startX - now.position.x) * x + (startZ - now.position.y) * z;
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
            stage.glows.add([startX, height, startZ, 0.45], rgb(theme.hot, strength * thick * 9));
        };
    };

/** A spear that flies straight through everyone, shedding leaves. */
export const createSpearThrow =
    (stage: Stage): FlyingEffect =>
    ({ position, facing, radius, theme }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        const leaves = createStream(130);
        return ({ part, ended }, _, seconds) => {
            const middle = 0.4 + (radius - 1.2) * part;
            const at = [position.x + x * middle, HEIGHT, position.y + z * middle] as const;
            const thick = 0.2 * getBodyLeft(ended);
            if (thick > 0) stage.spears.add([...at, LENGTH], [facing, 0, thick, 1.5], hot, main);
            const light = getLightLeft(ended);
            if (light > 0) stage.glows.add([...at, 1], rgb(theme.main, 0.8 * light));
            for (let i = leaves(seconds); i > 0; i--) {
                stage.particles.emit('shards', {
                    position: [at[0], HEIGHT + between(-0.2, 0.2), at[2]],
                    velocity: [between(-1.5, 1.5), between(-0.5, 1.5), between(-1.5, 1.5)],
                    life: between(0.3, 0.7),
                    size: between(0.05, 0.1),
                    color: rgb(theme.main, between(0.5, 1.1)),
                    drag: 2,
                    gravity: 4,
                });
            }
        };
    };
