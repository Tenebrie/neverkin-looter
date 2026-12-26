import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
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
    (stage: Stage, { sparks, thick, shake }: ThrustStyle): Effect =>
    (effect) => {
        const { position, facing, radius, theme } = effect;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        const reached = { x: position.x + x * radius * 0.9, y: position.y + z * radius * 0.9 };
        const from = stage.getWeaponEnd(effect)?.tip.y ?? HEIGHT;
        if (shake > 0) {
            stage.shake(effect, shake);
            stage.flash({ theme, position: reached }, 30, 0.2, 8);
        }
        stage.burst(
            'sparks',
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
        return (now) => {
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
            stage.thorns.add([...at, length], [yaw, pitch, thick * strength, 1.5], hot, main);
            stage.glows.add([startX, height, startZ, 0.45], rgb(theme.hot, strength * thick * 9));
        };
    };

/** A spear that flies straight through everyone, shedding leaves. */
export const createSpearThrow =
    (stage: Stage): Effect =>
    ({ position, facing, radius, theme }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        const leaves = createStream(130);
        return ({ progress }, seconds) => {
            const flown = Math.min(1, progress / 0.8);
            const fading = Math.max(0, (progress - 0.8) / 0.2);
            const middle = 0.4 + (radius - 1.2) * flown;
            const at = [position.x + x * middle, HEIGHT, position.y + z * middle] as const;
            stage.spears.add([...at, LENGTH], [facing, 0, 0.2 * (1 - fading), 1.5], hot, main);
            stage.glows.add([...at, 1], rgb(theme.main, 0.8 * (1 - fading)));
            if (flown >= 1) return;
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

/**
 * A thorn shot from a weapon: a flash where it leaves, and a thin streak that sheds a few leaves. Those of a fan share
 * one flash between them. One with an `edge` lights up there, and flies on brighter and thicker.
 */
export const createThorn =
    (stage: Stage): Effect =>
    (effect, { share }) => {
        const { position, facing, radius, theme, height = 1.8, edge = Infinity } = effect;
        // One of so many, as `share` goes by the root of that.
        const part = share ** 2;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        // Where a weapon ends that is held out ahead.
        const [ahead, high] = [height * 0.5, height * 0.7];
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
        const leaves = createStream(45);
        return ({ progress }, seconds) => {
            const out = Math.max(ahead, radius * progress);
            const level = high + (Math.min(high, 1.2) - high) * progress;
            const at = [position.x + x * out, level, position.y + z * out] as const;
            const isCharged = progress >= edge;
            // It flares up as it charges, and settles above what it was.
            const flare = isCharged ? Math.max(0, 1 - (progress - edge) / 0.15) : 0;
            const [length, thick] = isCharged ? [1.3, 0.15 + 0.1 * flare] : [0.9, 0.09];
            stage.spears.add([...at, length], [facing, 0, thick, 1.7], hot, main);
            stage.glows.add(
                [...at, isCharged ? 0.6 + 0.6 * flare : 0.45],
                // In its own colour, as that says what it deals.
                rgb(theme.main, isCharged ? 1.5 + flare : 0.9),
            );
            if (progress < 0.18) {
                const left = 1 - progress / 0.18;
                stage.glows.add(
                    [muzzle.x, high, muzzle.y, 0.9 * left],
                    rgb(theme.hot, left * part),
                );
            }
            for (let i = leaves(seconds); i > 0; i--)
                stage.particles.emit('shards', {
                    position: [at[0], level, at[2]],
                    velocity: [between(-0.8, 0.8), between(-0.3, 0.9), between(-0.8, 0.8)],
                    life: between(0.25, 0.5),
                    size: between(0.03, 0.06),
                    color: rgb(theme.main, between(0.5, 1.1)),
                    drag: 2,
                    gravity: 4,
                });
        };
    };
