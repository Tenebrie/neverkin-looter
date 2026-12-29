import type { Foot, Stand } from './legs.ts';

// Feet that run without ever sliding or jumping. A gait says where each would be, as if it had always been
// going. Each really leaves the ground from where it stood, and gets to where the gait has it as it lands.

/** Where the gait has a foot, as seen from the body. */
export interface StridePlace extends Foot {
    /** How far it has come through the air, from 0 to 1. Undefined while it is on the ground. */
    swing: number | undefined;
}

/** A foot this far behind the gait, in the measures of the body, comes along even if it isn't its turn. */
const TOO_FAR = 0.5;
/** Further than any leg reaches: the body was put somewhere else, such as by a portal, and its feet are too. */
const ELSEWHERE = 2;
/** How soon it then gets there, and how soon one is down that has landed early, per second. */
const HURRY = 16;
const DOWN = 30;
/** How much higher a foot is lifted that starts away from where the gait has it, so that it doesn't shuffle. */
const HIGHER = { perMetre: 0.3, most: 0.12 };
/** For a foot that isn't in the air. A number like all others, as this runs for every foot in every frame. */
const ON_GROUND = -1;

/** Lets each of so many feet start its strides from where it is. */
export function createStriding(count: number) {
    const states = Array.from({ length: count }, () => ({
        isGoing: false,
        /** Where it is, in the world. */
        ...{ x: 0, z: 0, lift: 0 },
        /** How far that is from where the gait has it, while it is in the air. */
        ...{ awayX: 0, awayZ: 0, awayLift: 0 },
        swing: ON_GROUND,
        /** Where in its swing it left the ground, and how much higher it goes because it has far to go. */
        ...{ leftAt: 0, higher: 0 },
    }));
    const shown: Foot = { x: 0, z: 0, lift: 0 };
    return {
        /** Something else has the foot, such as a stance. It starts from there the next time. */
        release(index: number): void {
            const state = states[index];
            if (state) state.isGoing = false;
        },
        /** Moves a foot on by a frame. `from` is where it is if it only begins to stride. The result is reused. */
        update(
            index: number,
            gait: Readonly<StridePlace>,
            from: Readonly<Foot>,
            { x, z, turn, size }: Stand,
            step: number,
        ): Readonly<Foot> {
            const state = states[index];
            if (!state) return gait;
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            if (!state.isGoing) {
                state.isGoing = true;
                state.swing = ON_GROUND;
                state.x = x + (from.x * cos + from.z * sin) * size;
                state.z = z + (from.z * cos - from.x * sin) * size;
                state.lift = from.lift;
            }
            const gaitX = x + (gait.x * cos + gait.z * sin) * size;
            const gaitZ = z + (gait.z * cos - gait.x * sin) * size;
            if (Math.hypot(gaitX - state.x, gaitZ - state.z) / size > ELSEWHERE) {
                state.x = gaitX;
                state.z = gaitZ;
                state.lift = gait.lift;
                state.swing = ON_GROUND;
            }
            const swing = gait.swing ?? ON_GROUND;
            if (swing === ON_GROUND) {
                // Where it landed is where it stays, unless she is somewhere else by now.
                const away = Math.hypot(gaitX - state.x, gaitZ - state.z) / size;
                if (away > TOO_FAR) {
                    const part = 1 - Math.exp(-step * HURRY);
                    state.x += (gaitX - state.x) * part;
                    state.z += (gaitZ - state.z) * part;
                }
                state.lift *= Math.exp(-step * DOWN);
            } else {
                if (state.swing === ON_GROUND || swing < state.swing) {
                    state.awayX = state.x - gaitX;
                    state.awayZ = state.z - gaitZ;
                    state.awayLift = state.lift - gait.lift;
                    state.leftAt = swing;
                    const far = Math.hypot(state.awayX, state.awayZ) / size;
                    state.higher = Math.min(HIGHER.most, far * HIGHER.perMetre);
                } else {
                    const left = (1 - swing) / Math.max(1e-6, 1 - state.swing);
                    state.awayX *= left;
                    state.awayZ *= left;
                    state.awayLift *= left;
                }
                state.x = gaitX + state.awayX;
                state.z = gaitZ + state.awayZ;
                const part = (swing - state.leftAt) / Math.max(1e-6, 1 - state.leftAt);
                const higher = state.higher * 4 * part * (1 - part);
                state.lift = Math.max(0, gait.lift + state.awayLift + higher);
            }
            state.swing = swing;
            const [dx, dz] = [(state.x - x) / size, (state.z - z) / size];
            shown.x = dx * cos - dz * sin;
            shown.z = dx * sin + dz * cos;
            shown.lift = state.lift;
            return shown;
        },
    };
}
