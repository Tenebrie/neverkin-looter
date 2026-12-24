import type { FreeMove } from '../moveTypes.ts';

/** Two rounds on the toes of one foot, with the arms rounded overhead. */
export const pirouette: FreeMove = {
    moments: [
        // Down into the knees, with the arms open for the swing.
        { at: -0.45, hand: [0.36, 0.36, 0.24], other: [0.12, 0.36, -0.5], sink: 0.1, turn: -0.25 },
        { at: 0, hand: [0.3, 0.66, 0.2], other: [0.26, 0.62, -0.28], sink: 0.02, turn: 0.1 },
        { at: 0.18, hand: [0.13, 0.98, 0.13], other: [0.13, 0.98, -0.13], sink: 0, turn: 0 },
        { at: 0.72, hand: [0.13, 0.98, 0.13], other: [0.13, 0.98, -0.13], turn: 0 },
        { at: 1, hand: [0.12, 0.42, 0.44], other: [0.16, 0.4, -0.46], sink: 0.04 },
        ...[
            { at: -0.45, spin: 0.05, step: -0.24, legs: 1, yaw: 0, pitch: 0.4 },
            { at: 0, spin: -0.16, step: -0.05, rise: 0.02, raise: 0.4, knee: 0.8, rear: 0.12 },
            { at: 0.18, spin: -0.75, rise: 0.05, step: 0, raise: 1, knee: 1.9, pitch: 1.1 },
            { at: 0.45, spin: -1.48, rise: 0.05, raise: 1, knee: 1.9, rear: 0.28 },
            { at: 0.7, spin: -1.87, rise: 0.04, raise: 0.7, knee: 1.4, pitch: 1.1, rear: 0.12 },
            { at: 0.9, spin: -2, rise: 0, raise: 0, knee: 0, legs: 1, rear: 0 },
            { at: 1, step: -0.2, legs: 0.5 },
        ],
        ...[
            { at: 0, flare: 0.35 },
            { at: 0.25, flare: 1 },
            { at: 0.55, flare: 0.9 },
            { at: 0.9, flare: 0.25 },
        ],
    ],
};

/** A deep curtsy, arms wide, and slowly up again. */
export const curtsy: FreeMove = {
    moments: [
        { at: -0.6, hand: [0.14, 0.4, 0.4], other: [0.14, 0.4, -0.4], bow: -0.08, step: 0.16 },
        { at: 0, hand: [0.04, 0.32, 0.54], other: [0.04, 0.32, -0.54], bow: 0.5, sink: 0.26 },
        { at: 0.2, hand: [0.02, 0.28, 0.56], other: [0.02, 0.28, -0.56], bow: 0.58, sink: 0.31 },
        { at: 0.55, hand: [0.02, 0.28, 0.56], other: [0.02, 0.28, -0.56], bow: 0.55, sink: 0.3 },
        { at: 1, hand: [0.06, 0.12, 0.42], other: [0.08, 0.16, -0.44], bow: 0.06, sink: 0.03 },
        ...[
            { at: 0, step: 0.28, shift: 0.14, lean: 0.14, flare: 0.45, yaw: -0.8, pitch: -0.3 },
            { at: 0.2, step: 0.3, shift: 0.17, lean: 0.18, flare: 0.5 },
            { at: 0.55, step: 0.3, shift: 0.17, lean: 0.17, flare: 0.5, yaw: -0.8, pitch: -0.3 },
            { at: 1, step: 0.12, shift: 0.02, lean: 0, flare: 0 },
        ],
    ],
};

/** An arm held out to a partner. */
export const invite: FreeMove = {
    moments: [
        { at: -0.4, hand: [-0.04, 0.06, 0.32], other: [0.2, 0.44, -0.3], turn: 0.05, bow: -0.04 },
        { at: 0, hand: [-0.1, 0.12, 0.34], other: [0.5, 0.42, -0.18], turn: -0.33, bow: 0.12 },
        { at: 0.2, hand: [-0.12, 0.13, 0.33], other: [0.54, 0.36, -0.17], turn: -0.38, bow: 0.22 },
        { at: 0.6, hand: [-0.12, 0.13, 0.33], other: [0.53, 0.35, -0.17], turn: -0.36, bow: 0.2 },
        ...[
            { at: 0, lean: 0.12, sink: 0.04, shift: 0.05, step: -0.3, flare: 0.1 },
            { at: 0.2, lean: 0.17, sink: 0.07, shift: 0.07, step: -0.36, flare: 0.12 },
            { at: 0.6, lean: 0.15, sink: 0.06, shift: 0.06, step: -0.36 },
        ],
    ],
};

/** Along the ground on one foot, the other one far behind. */
export const glide: FreeMove = {
    moments: [
        { at: -0.5, sink: 0.08, legs: 1 },
        { at: 0, hand: [-0.36, 0.42, 0.38], other: [0.52, 0.48, -0.17], yaw: -2.4, pitch: 0.2 },
        { at: 0.12, hand: [-0.42, 0.46, 0.34], other: [0.54, 0.51, -0.16], yaw: -2.6, pitch: 0.25 },
        { at: 0.75, hand: [-0.42, 0.44, 0.34], other: [0.54, 0.5, -0.16], yaw: -2.5, pitch: 0.2 },
        { at: 1, hand: [-0.1, 0.2, 0.36], other: [0.3, 0.3, -0.3], yaw: -0.8 },
        ...[
            { at: 0, sink: 0.16, lean: 0.36, raise: -0.7, knee: 0.45, legs: 1, flare: 0.2 },
            { at: 0.12, sink: 0.17, lean: 0.42, raise: -0.98, knee: 0.22, flare: 0.28 },
            { at: 0.75, sink: 0.16, lean: 0.4, raise: -0.92, knee: 0.25, legs: 1, flare: 0.25 },
            { at: 1, sink: 0.03, lean: 0.06, raise: -0.1, knee: 0.1, legs: 0.3, flare: 0 },
        ],
    ],
};
