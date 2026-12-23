import type { Pose } from '../renderer.ts';

/**
 * How weapons are held and used, for every body with two arms. All of it is as seen from the hips, with
 * x ahead, y up and z to the right, in the proportions of a person, so that bodies share it.
 */

/** How a weapon is held. Weapons that are held alike move alike. */
export type Grip = 'blade' | 'pole' | 'handgun' | 'staff' | 'fist';

/** Where a weapon is at one moment, and what the rest of the body does along with it. */
export interface Hold {
    /** Where the right hand is, on the weapon's grip. */
    hand: readonly [x: number, y: number, z: number];
    /** Where the weapon points: to the left and up from straight ahead, in radians. */
    yaw: number;
    pitch: number;
    /** How far the weapon is turned around itself, such as for the edge of a blade. */
    roll: number;
    /** How far the chest turns to the left, in radians. */
    turn: number;
    /** How far the chest leans ahead, in radians. */
    lean: number;
    /** How much the left hand is on the weapon too, from 0 to 1. */
    both: number;
}

/** A moment of a move: `at` goes from -1, as it begins, over 0, as it hits, to 1, as it ends. */
type Moment = Partial<Hold> & { at: number };

/** How each weapon rests. Moves start and end here, and what a moment leaves out stays as it is here. */
const RESTS: Readonly<Record<Grip, Hold>> = {
    // Low at the side, with the point ahead and a little up.
    blade: {
        ...{ hand: [0.2, 0.02, 0.3], yaw: 0.15, pitch: 0.45, roll: 0 },
        ...{ turn: 0, lean: 0, both: 0 },
    },
    // Across the body in both hands, with the point ahead.
    pole: {
        ...{ hand: [-0.05, 0.26, 0.25], yaw: 0, pitch: 0.06, roll: 0 },
        ...{ turn: 0, lean: 0, both: 1 },
    },
    // Beside the hip, pointing down and ahead.
    handgun: {
        ...{ hand: [0.2, 0.06, 0.27], yaw: 0.1, pitch: -0.55, roll: 0 },
        ...{ turn: 0, lean: 0, both: 0 },
    },
    // Upright beside them, as one leans on it.
    staff: {
        ...{ hand: [0.28, 0.2, 0.32], yaw: 0, pitch: 1.42, roll: 0 },
        ...{ turn: 0, lean: 0, both: 0 },
    },
    // An empty hand, hanging at the side.
    fist: {
        ...{ hand: [0.05, -0.04, 0.29], yaw: 0, pitch: 0, roll: 0 },
        ...{ turn: 0, lean: 0, both: 0 },
    },
};

type Moves = Readonly<Partial<Record<Pose, readonly Moment[]>>>;

const BLADE: Moves = {
    thrust: [
        { at: -0.35, hand: [-0.12, 0.3, 0.32], yaw: 0, pitch: 0.05, roll: 1.2, turn: -0.4 },
        { at: 0, hand: [0.5, 0.42, 0.12], yaw: 0, pitch: 0, roll: 1.2, turn: 0.35, lean: 0.12 },
        { at: 0.12, hand: [0.58, 0.44, 0.08], yaw: 0, pitch: 0, roll: 1.2, turn: 0.45, lean: 0.16 },
        { at: 0.35, hand: [0.54, 0.42, 0.1], yaw: 0, pitch: 0.05, roll: 1, turn: 0.35, lean: 0.12 },
    ],
    // From the right to the left, with the edge ahead.
    slash: [
        { at: -0.35, hand: [0, 0.56, 0.42], yaw: -1.5, pitch: 0.55, roll: 1.57, turn: -0.6 },
        {
            at: 0,
            hand: [0.48, 0.42, 0.16],
            yaw: -0.25,
            pitch: 0.1,
            roll: 1.57,
            turn: 0.1,
            lean: 0.08,
        },
        {
            at: 0.16,
            hand: [0.36, 0.34, -0.26],
            yaw: 1.35,
            pitch: -0.1,
            roll: 1.57,
            turn: 0.6,
            lean: 0.08,
        },
        { at: 0.45, hand: [0.26, 0.28, -0.3], yaw: 1.7, pitch: -0.1, roll: 1.4, turn: 0.55 },
    ],
    overhead: [
        { at: -0.3, hand: [-0.08, 0.92, 0.2], yaw: 0, pitch: 2.2, turn: -0.25, lean: -0.1 },
        { at: 0, hand: [0.44, 0.52, 0.1], yaw: 0, pitch: 0.2, turn: 0.2, lean: 0.18 },
        { at: 0.14, hand: [0.38, 0.12, 0.08], yaw: 0, pitch: -0.7, turn: 0.3, lean: 0.28 },
        { at: 0.45, hand: [0.36, 0.1, 0.1], yaw: 0, pitch: -0.65, turn: 0.25, lean: 0.22 },
    ],
    // All the way around from behind, in both hands.
    powerStrike: [
        {
            at: -0.3,
            hand: [-0.24, 0.62, 0.34],
            yaw: -2.1,
            pitch: 0.5,
            roll: 1.57,
            turn: -0.95,
            lean: -0.08,
            both: 1,
        },
        {
            at: 0,
            hand: [0.46, 0.4, 0.1],
            yaw: -0.2,
            pitch: 0,
            roll: 1.57,
            turn: 0.25,
            lean: 0.2,
            both: 1,
        },
        {
            at: 0.18,
            hand: [0.24, 0.42, -0.34],
            yaw: 1.9,
            pitch: 0.25,
            roll: 1.57,
            turn: 1,
            lean: 0.18,
            both: 1,
        },
        {
            at: 0.5,
            hand: [0.2, 0.42, -0.32],
            yaw: 2,
            pitch: 0.3,
            roll: 1.5,
            turn: 0.85,
            lean: 0.08,
            both: 0.6,
        },
    ],
};

const POLE: Moves = {
    thrust: [
        { at: -0.5, hand: [-0.22, 0.28, 0.27], yaw: 0, pitch: 0.04, turn: -0.18 },
        { at: 0, hand: [0.32, 0.32, 0.18], yaw: 0, pitch: 0.02, turn: 0.18, lean: 0.06 },
        { at: 0.1, hand: [0.44, 0.33, 0.16], yaw: 0, pitch: 0.01, turn: 0.24, lean: 0.08 },
        { at: 0.35, hand: [0.42, 0.33, 0.16], yaw: 0, pitch: 0.01, turn: 0.22, lean: 0.07 },
    ],
    slash: [
        { at: -0.35, hand: [-0.12, 0.42, 0.38], yaw: -1.2, pitch: 0.25, turn: -0.6 },
        { at: 0, hand: [0.1, 0.36, 0.24], yaw: -0.2, pitch: 0.02, turn: 0.05, lean: 0.08 },
        { at: 0.18, hand: [0.18, 0.3, 0.14], yaw: 1.05, pitch: -0.08, turn: 0.55, lean: 0.08 },
        { at: 0.45, hand: [0.14, 0.28, 0.16], yaw: 1.15, pitch: -0.05, turn: 0.5 },
    ],
    overhead: [
        { at: -0.3, hand: [-0.2, 0.62, 0.22], yaw: 0, pitch: 1.35, turn: -0.2, lean: -0.1 },
        { at: 0, hand: [0.1, 0.5, 0.16], yaw: 0, pitch: 0.15, turn: 0.1, lean: 0.16 },
        { at: 0.14, hand: [0.12, 0.44, 0.14], yaw: 0, pitch: -0.42, turn: 0.15, lean: 0.24 },
        { at: 0.45, hand: [0.1, 0.42, 0.15], yaw: 0, pitch: -0.38, turn: 0.12, lean: 0.18 },
    ],
    powerStrike: [
        { at: -0.35, hand: [-0.46, 0.3, 0.3], yaw: 0, pitch: 0.06, turn: -0.5, lean: -0.08 },
        { at: 0, hand: [0.4, 0.34, 0.16], yaw: 0, pitch: 0, turn: 0.4, lean: 0.24 },
        { at: 0.1, hand: [0.54, 0.35, 0.12], yaw: 0, pitch: 0, turn: 0.5, lean: 0.3 },
        { at: 0.4, hand: [0.5, 0.35, 0.12], yaw: 0, pitch: 0, turn: 0.45, lean: 0.26 },
    ],
};

const HANDGUN: Moves = {
    // Up from the hip, and thrown up a little by the shot.
    quickShot: [
        { at: -0.2, hand: [0.5, 0.5, 0.12], yaw: 0, pitch: 0, turn: 0.2 },
        { at: 0, hand: [0.54, 0.5, 0.1], yaw: 0, pitch: 0, turn: 0.22 },
        { at: 0.08, hand: [0.4, 0.58, 0.12], yaw: 0, pitch: 0.55, turn: 0.1, lean: -0.05 },
        { at: 0.35, hand: [0.5, 0.5, 0.11], yaw: 0, pitch: 0.04, turn: 0.2 },
        { at: 0.6, hand: [0.5, 0.49, 0.12], yaw: 0, pitch: 0, turn: 0.2 },
    ],
    // From one side to the other.
    wideShot: [
        { at: -0.3, hand: [0.36, 0.44, 0.42], yaw: -0.8, pitch: 0, turn: -0.35 },
        { at: 0, hand: [0.52, 0.48, 0.14], yaw: -0.1, pitch: 0.06, turn: 0.1 },
        { at: 0.22, hand: [0.42, 0.46, -0.2], yaw: 0.8, pitch: 0.12, turn: 0.5 },
        { at: 0.5, hand: [0.4, 0.44, -0.18], yaw: 0.75, pitch: 0, turn: 0.45 },
    ],
    // Steadied with the other hand, and it kicks.
    powerShot: [
        { at: -0.55, hand: [0.46, 0.54, 0.05], yaw: 0, pitch: 0, turn: 0.12, both: 1 },
        { at: 0, hand: [0.5, 0.54, 0.04], yaw: 0, pitch: 0, turn: 0.12, lean: 0.06, both: 1 },
        {
            at: 0.07,
            hand: [0.24, 0.74, 0.1],
            yaw: 0,
            pitch: 1.05,
            turn: -0.2,
            lean: -0.18,
            both: 0.7,
        },
        { at: 0.5, hand: [0.4, 0.5, 0.08], yaw: 0, pitch: 0.1, turn: 0.08, both: 0.8 },
    ],
};

const STAFF: Moves = {
    // A light swish: the head of the staff dips ahead.
    quickShot: [
        { at: -0.3, hand: [0.14, 0.34, 0.34], yaw: -0.2, pitch: 1.75, turn: -0.25 },
        { at: 0, hand: [0.46, 0.42, 0.16], yaw: 0, pitch: 0.62, turn: 0.25, lean: 0.06 },
        { at: 0.12, hand: [0.48, 0.4, 0.12], yaw: 0.05, pitch: 0.45, turn: 0.32, lean: 0.08 },
        { at: 0.4, hand: [0.42, 0.36, 0.18], yaw: 0, pitch: 0.75, turn: 0.2 },
    ],
    wideShot: [
        { at: -0.3, hand: [0.2, 0.42, 0.44], yaw: -1.3, pitch: 0.7, turn: -0.5 },
        { at: 0, hand: [0.46, 0.42, 0.16], yaw: -0.15, pitch: 0.4, turn: 0.1 },
        { at: 0.22, hand: [0.34, 0.4, -0.2], yaw: 1.2, pitch: 0.5, turn: 0.55 },
        { at: 0.5, hand: [0.3, 0.36, -0.14], yaw: 1.1, pitch: 0.7, turn: 0.45 },
    ],
    // Raised in both hands, and brought down to point at them.
    powerShot: [
        {
            at: -0.45,
            hand: [0.16, 0.62, 0.16],
            yaw: 0,
            pitch: 1.6,
            turn: -0.15,
            lean: -0.12,
            both: 1,
        },
        { at: 0, hand: [0.3, 0.4, 0.16], yaw: 0, pitch: 0.12, turn: 0.2, lean: 0.14, both: 1 },
        { at: 0.1, hand: [0.18, 0.42, 0.2], yaw: 0, pitch: 0.3, turn: 0.05, lean: -0.05, both: 1 },
        { at: 0.5, hand: [0.26, 0.38, 0.18], yaw: 0, pitch: 0.2, turn: 0.12, both: 1 },
    ],
};

/** Punches, for whoever has nothing better in their hands. */
const FIST: Moves = {
    thrust: [
        { at: -0.35, hand: [0.08, 0.36, 0.26], turn: -0.4 },
        { at: 0, hand: [0.54, 0.46, 0.08], turn: 0.4, lean: 0.12 },
        { at: 0.12, hand: [0.58, 0.47, 0.06], turn: 0.48, lean: 0.16 },
        { at: 0.4, hand: [0.34, 0.36, 0.16], turn: 0.15, lean: 0.05 },
    ],
    // A hook, around from the side.
    slash: [
        { at: -0.35, hand: [0, 0.46, 0.46], turn: -0.6 },
        { at: 0, hand: [0.48, 0.48, 0.12], turn: 0.25, lean: 0.08 },
        { at: 0.16, hand: [0.38, 0.44, -0.2], turn: 0.65, lean: 0.1 },
        { at: 0.45, hand: [0.26, 0.32, 0], turn: 0.35 },
    ],
    overhead: [
        { at: -0.3, hand: [0, 0.94, 0.18], turn: -0.2, lean: -0.1 },
        { at: 0, hand: [0.46, 0.5, 0.1], turn: 0.2, lean: 0.2 },
        { at: 0.14, hand: [0.4, 0.14, 0.1], turn: 0.3, lean: 0.3 },
        { at: 0.45, hand: [0.34, 0.12, 0.14], turn: 0.2, lean: 0.18 },
    ],
    // Up from below, with the whole body.
    powerStrike: [
        { at: -0.35, hand: [-0.12, 0, 0.36], turn: -0.75, lean: 0.12 },
        { at: 0, hand: [0.44, 0.5, 0.08], turn: 0.45, lean: 0.1 },
        { at: 0.14, hand: [0.38, 0.78, 0.04], turn: 0.7, lean: -0.08 },
        { at: 0.45, hand: [0.3, 0.6, 0.12], turn: 0.4, lean: -0.02 },
    ],
};

export const MOVES: Readonly<Record<Grip, Moves>> = {
    blade: BLADE,
    pole: POLE,
    handgun: HANDGUN,
    staff: STAFF,
    fist: FIST,
};

/** Of the moves of its kind, the one that others without a move of their own are shown as. */
const INSTEAD: Readonly<Partial<Record<Pose, Pose>>> = {
    jab: 'thrust',
    lunge: 'powerStrike',
};

const ease = (part: number) => part * part * (3 - 2 * part);

/** Between two holds, at `part` of the way. */
export function mixHolds(from: Hold, to: Hold, part: number): Hold {
    const mix = (a: number, b: number) => a + (b - a) * part;
    return {
        hand: [
            mix(from.hand[0], to.hand[0]),
            mix(from.hand[1], to.hand[1]),
            mix(from.hand[2], to.hand[2]),
        ],
        yaw: mix(from.yaw, to.yaw),
        pitch: mix(from.pitch, to.pitch),
        roll: mix(from.roll, to.roll),
        turn: mix(from.turn, to.turn),
        lean: mix(from.lean, to.lean),
        both: mix(from.both, to.both),
    };
}

/** How a weapon is held while nothing is done with it. */
export const getRest = (grip: Grip): Hold => RESTS[grip];

/** How a weapon is held in the middle of a move, or undefined if weapons held like this don't do it. */
export function getHold(grip: Grip, pose: Pose, progress: number): Hold | undefined {
    const moments = MOVES[grip][pose] ?? MOVES[grip][INSTEAD[pose] ?? pose];
    if (!moments) return undefined;
    const rest = RESTS[grip];
    let from: { at: number; hold: Hold } = { at: -1, hold: rest };
    for (const { at, ...moment } of [...moments, { at: 1 }]) {
        const hold = { ...rest, ...moment };
        if (progress <= at) {
            const part = (progress - from.at) / Math.max(1e-6, at - from.at);
            return mixHolds(from.hold, hold, ease(Math.min(1, Math.max(0, part))));
        }
        from = { at, hold };
    }
    return rest;
}
