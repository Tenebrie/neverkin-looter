import { createSpring } from '../render/three/spring.ts';
import { approach, clamp01 } from './motion.ts';

/** How a liquid moves: how quickly it rises, swings back and comes to rest. */
interface Liquid {
    rise: number;
    spring: number;
    drag: number;
    calm: number;
}
export const THIN: Liquid = { rise: 5, spring: 52, drag: 3.6, calm: 1.3 };
export const THICK: Liquid = { rise: 3.2, spring: 16, drag: 4.5, calm: 2 };

/** Changes smaller than this happen all the time, such as from health recovery, and move nothing. */
const NOTABLE = 0.004;
const FALL = 16;
const GHOST_FALL = 2.6;

/** How much there is of something, and the most there can be. */
export interface Amount {
    now: number;
    most: number;
}

export const getPart = ({ now, most }: Amount): number => (most > 0 ? clamp01(now / most) : 0);

/**
 * What was gained, or lost if negative, as a part of the most there can be. When that itself changes,
 * such as with an item, the part that is full does too, but nothing was gained or lost by that.
 */
export function getChange(before: Amount, after: Amount): number {
    if (after.most <= 0) return 0;
    return (after.now - Math.min(before.now, after.most)) / after.most;
}

/** The level of a liquid in its orb, with what was just lost, and how it sloshes. */
export function createLiquidMotion({ rise, spring, drag, calm }: Liquid) {
    let last: Amount | undefined;
    let [level, ghost, wave, hit, gain] = [0, 0, 0.15, 0, 0];
    const tilt = createSpring(Math.sqrt(spring) / (Math.PI * 2), drag / (2 * Math.sqrt(spring)));
    let side = 1;
    const shake = (by: number) => {
        // By turns, so that hits in a row don't pile it up on one side.
        side = -side;
        tilt.velocity += by * 0.34 * side;
        wave = Math.min(0.7, wave + by * 0.16);
    };
    return {
        move(amount: Amount, seconds: number): void {
            const target = getPart(amount);
            // It starts out as it is, without filling up first.
            if (!last) level = ghost = target;
            const change = getChange(last ?? amount, amount);
            last = amount;
            if (change < -NOTABLE) {
                // The larger the loss, the brighter. A sixth of it all is as bright as it gets.
                hit = Math.max(hit, Math.min(1, -change * 6));
                shake(Math.min(2.5, -change * 12));
            }
            if (change > NOTABLE) {
                gain = Math.max(gain, Math.min(1, change * 6));
                shake(Math.min(0.6, change * 4));
            }
            level = approach(level, target, target < level ? FALL : rise, seconds);
            ghost = Math.max(level, approach(ghost, level, GHOST_FALL, seconds));
            // A pendulum.
            tilt.update(0, 0, seconds);
            wave = approach(wave, 0.1, calm, seconds);
            hit = approach(hit, 0, 6.5, seconds);
            gain = approach(gain, 0, 2.6, seconds);
        },
        /** Flashes at least this brightly, for a hit that took none of it. */
        flash(brightness: number): void {
            hit = Math.max(hit, brightness);
            shake(brightness);
        },
        get level() {
            return level;
        },
        get hit() {
            return hit;
        },
        describe: () => ({
            uLevel: level,
            uGhost: ghost,
            uTilt: tilt.value,
            uWave: wave,
            uHit: hit,
            uGain: gain,
            uPower: level,
        }),
    };
}
