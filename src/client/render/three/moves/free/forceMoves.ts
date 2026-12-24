import type { FreeMove } from '../moveTypes.ts';

/**
 * A fist down to the ground, with all of them behind it, and slowly up again. The other arm goes up behind
 * them, with whatever is in its hand.
 */
export const groundSlam: FreeMove = {
    moments: [
        { at: -0.35, hand: [0.26, 0.4, 0.36], other: [0.02, 0.98, -0.3], turn: 0.4, lean: -0.2 },
        { at: 0, hand: [-0.22, 0.4, 0.42], other: [0.5, 0.32, -0.16], turn: -0.3, lean: 1.15 },
        { at: 0.12, hand: [-0.28, 0.46, 0.42], other: [0.49, 0.3, -0.16], turn: -0.35, lean: 1.22 },
        { at: 0.4, hand: [-0.26, 0.42, 0.42], other: [0.49, 0.3, -0.16], turn: -0.32, lean: 1.18 },
        { at: 0.8, hand: [0.06, 0.22, 0.52], other: [0.3, 0.1, -0.24], turn: -0.12, lean: 0.4 },
        ...[
            { at: -0.35, sink: 0, rise: 0.08, shift: -0.06, step: -0.1, bow: -0.05 },
            { at: 0, sink: 0.45, rise: 0, shift: 0.08, step: -0.56, bow: 0.1, flare: 0.3 },
            { at: 0.12, sink: 0.5, shift: 0.1, step: -0.58, bow: 0.3, flare: 0.5 },
            { at: 0.4, sink: 0.48, shift: 0.1, step: -0.58, bow: 0.25, flare: 0.2 },
            { at: 0.8, sink: 0.16, shift: 0.05, step: -0.4, bow: 0.05, flare: 0.05 },
        ],
        // A blade points up and away behind them, clear of the head.
        ...[
            { at: 0, yaw: -1.5, pitch: 0.8 },
            { at: 0.4, yaw: -1.5, pitch: 0.8 },
        ],
        ...[
            { at: -0.3, rear: 0.5 },
            { at: 0, rear: 0 },
        ],
    ],
};

/** Reaching far out, closing the hand on it, and hauling it in with a step back. */
export const pull: FreeMove = {
    moments: [
        { at: -0.4, hand: [0.3, 0.42, 0.22], other: [0.53, 0.52, -0.1], turn: -0.5, lean: 0.3 },
        { at: -0.12, hand: [0.32, 0.42, 0.2], other: [0.54, 0.5, -0.1], turn: -0.52, lean: 0.32 },
        { at: 0, hand: [0.26, 0.38, 0.26], other: [0.42, 0.44, -0.18], turn: -0.1, lean: 0.1 },
        { at: 0.2, hand: [0.1, 0.3, 0.38], other: [0.08, 0.3, -0.38], turn: 0.55, lean: -0.2 },
        { at: 0.55, hand: [0.1, 0.27, 0.38], other: [0.06, 0.27, -0.38], turn: 0.5, lean: -0.16 },
        ...[
            { at: -0.4, sink: 0.08, shift: 0.16, step: -0.4, bow: -0.05 },
            { at: -0.12, sink: 0.09, shift: 0.17, step: -0.4 },
            { at: 0, sink: 0.12, shift: 0.04, step: -0.2, bow: 0.1 },
            { at: 0.2, sink: 0.16, shift: -0.17, step: 0.44, bow: 0.12, flare: 0.3 },
            { at: 0.55, sink: 0.12, shift: -0.13, step: 0.42, bow: 0.08 },
        ],
        ...[
            { at: 0, rear: 0 },
            { at: 0.2, rear: 0.34 },
            { at: 0.6, rear: 0 },
        ],
    ],
};

/** An underarm throw in a high arc. They look after it, on their toes. */
export const lob: FreeMove = {
    moments: [
        { at: -0.4, hand: [0.3, 0.36, 0.3], other: [-0.3, 0.12, -0.34], turn: 0.5, lean: 0.2 },
        { at: 0, hand: [0.06, 0.24, 0.42], other: [0.46, 0.34, -0.22], turn: -0.12, lean: 0.04 },
        { at: 0.16, hand: [-0.08, 0.2, 0.44], other: [0.3, 0.94, -0.22], turn: -0.42, lean: -0.14 },
        { at: 0.5, hand: [-0.06, 0.18, 0.42], other: [0.3, 0.9, -0.24], turn: -0.36, lean: -0.1 },
        ...[
            { at: -0.4, sink: 0.18, shift: -0.06, step: 0.3, bow: 0.1 },
            { at: 0, sink: 0.05, shift: 0.08, step: 0.34, bow: -0.1, flare: 0.1 },
            { at: 0.16, sink: 0, shift: 0.12, step: 0.34, bow: -0.26, flare: 0.3, yaw: -0.7 },
            { at: 0.5, sink: 0, shift: 0.09, step: 0.32, bow: -0.24 },
        ],
        ...[
            { at: -0.35, rear: 0 },
            { at: 0.16, rear: 0.22 },
            { at: 0.6, rear: 0 },
        ],
    ],
};
