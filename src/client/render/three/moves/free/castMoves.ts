import type { FreeMove } from '../moveTypes.ts';

/** A spell pushed out from the chest with the free hand, and the body behind it. */
export const cast: FreeMove = {
    then: 'castBack',
    moments: [
        { at: -0.45, hand: [0.2, 0.3, 0.34], other: [0.17, 0.42, -0.16], turn: 0.45, lean: -0.08 },
        { at: 0, hand: [-0.06, 0.26, 0.42], other: [0.46, 0.5, -0.12], turn: -0.25, lean: 0.14 },
        { at: 0.14, hand: [-0.2, 0.24, 0.42], other: [0.53, 0.52, -0.12], turn: -0.5, lean: 0.2 },
        { at: 0.5, hand: [-0.16, 0.2, 0.42], other: [0.47, 0.48, -0.15], turn: -0.42, lean: 0.14 },
        ...[
            { at: -0.45, sink: 0.07, shift: -0.09, step: -0.1, bow: 0.14 },
            { at: 0, sink: 0.07, shift: 0.12, step: -0.42, bow: 0, flare: 0.12 },
            { at: 0.14, sink: 0.1, shift: 0.18, step: -0.46, bow: -0.06, flare: 0.25, yaw: -0.7 },
            { at: 0.5, sink: 0.07, shift: 0.13, step: -0.44, bow: 0 },
        ],
        ...[
            { at: -0.3, rear: 0.16 },
            { at: 0.1, rear: 0 },
        ],
    ],
};

/** The next one, swept out from the other side by the hand that is still ahead. */
export const castBack: FreeMove = {
    then: 'cast',
    moments: [
        { at: -0.45, hand: [0.1, 0.24, 0.42], other: [0.16, 0.6, -0.42], turn: 0.5, lean: -0.06 },
        { at: 0, hand: [-0.02, 0.24, 0.42], other: [0.46, 0.52, -0.2], turn: 0.05, lean: 0.12 },
        { at: 0.16, hand: [-0.12, 0.2, 0.42], other: [0.5, 0.42, 0.06], turn: -0.4, lean: 0.17 },
        { at: 0.5, hand: [-0.1, 0.18, 0.4], other: [0.42, 0.36, 0.08], turn: -0.42, lean: 0.12 },
        ...[
            { at: -0.45, sink: 0.05, shift: -0.05, step: -0.2, bow: -0.05 },
            { at: 0, sink: 0.08, shift: 0.1, step: -0.4, bow: 0.04, flare: 0.15 },
            { at: 0.16, sink: 0.11, shift: 0.15, step: -0.44, bow: 0.1, flare: 0.3, yaw: -0.6 },
            { at: 0.5, sink: 0.07, shift: 0.11, step: -0.42, bow: 0.04 },
        ],
        ...[
            { at: -0.3, rear: 0.12 },
            { at: 0.1, rear: 0 },
        ],
    ],
};

/** Both hands gather it from around them and take it to the heart. It sinks in, and they breathe up. */
export const castOnSelf: FreeMove = {
    moments: [
        { at: -0.45, hand: [0.12, 0.5, 0.62], other: [0.12, 0.5, -0.62], bow: -0.14 },
        { at: 0, hand: [0.3, 0.4, 0.12], other: [0.28, 0.36, -0.08], bow: 0.3 },
        { at: 0.18, hand: [0.24, 0.36, 0.13], other: [0.16, 0.33, -0.03], bow: 0.5 },
        { at: 0.42, hand: [0.24, 0.35, 0.13], other: [0.16, 0.32, -0.03], bow: 0.46 },
        { at: 0.8, hand: [0.16, 0.24, 0.54], other: [0.16, 0.24, -0.54], bow: -0.22 },
        ...[
            { at: -0.45, lean: -0.1, sink: 0, step: 0.06, flare: 0.1 },
            { at: 0, lean: 0.1, sink: 0.08, step: 0.12, flare: 0 },
            { at: 0.18, lean: 0.18, sink: 0.13, step: 0.14 },
            { at: 0.42, lean: 0.16, sink: 0.12, step: 0.14, flare: 0.05 },
            { at: 0.8, lean: -0.12, sink: 0, step: 0.08, flare: 0.2 },
        ],
    ],
};

/** Something is scooped out of the ground, and both arms lift it as high as they go. */
export const raise: FreeMove = {
    moments: [
        { at: -0.4, hand: [0.34, 0.08, 0.36], other: [0.36, 0.04, -0.28], lean: 0.5, bow: 0.25 },
        { at: 0, hand: [0.42, 0.44, 0.34], other: [0.42, 0.44, -0.34], lean: 0.08, bow: 0 },
        { at: 0.22, hand: [0.2, 0.9, 0.46], other: [0.2, 0.9, -0.46], lean: -0.16, bow: -0.2 },
        { at: 0.55, hand: [0.16, 0.93, 0.48], other: [0.16, 0.93, -0.48], lean: -0.18, bow: -0.24 },
        ...[
            { at: -0.4, sink: 0.26, shift: 0.04, step: 0.24, flare: 0.1 },
            { at: 0, sink: 0.1, shift: 0.06, step: 0.26, flare: 0.2 },
            { at: 0.22, sink: 0, shift: 0.02, step: 0.24, flare: 0.4 },
            { at: 0.55, sink: 0, shift: 0.01, step: 0.22, flare: 0.2 },
        ],
        ...[
            { at: -0.4, rear: 0 },
            { at: 0.22, rear: 0.35 },
            { at: 0.55, rear: 0.25 },
            { at: 0.85, rear: 0 },
        ],
    ],
};

/**
 * Both hands ahead and open, leaning into it as against wind, for as long as it lasts. It pushes them back
 * once, slowly, and they lean in again.
 */
export const channel: FreeMove = {
    moments: [
        { at: -0.5, hand: [0.2, 0.4, 0.2], other: [0.2, 0.4, -0.2], lean: -0.06, shift: -0.06 },
        { at: 0, hand: [0.38, 0.58, 0.36], other: [0.41, 0.52, -0.34], lean: 0.24, shift: 0.1 },
        { at: 0.4, hand: [0.32, 0.61, 0.39], other: [0.37, 0.54, -0.36], lean: 0.17, shift: 0.05 },
        { at: 0.85, hand: [0.4, 0.56, 0.35], other: [0.43, 0.51, -0.33], lean: 0.27, shift: 0.12 },
        ...[
            { at: -0.5, sink: 0.05, step: -0.15, bow: 0.05 },
            { at: 0, sink: 0.13, step: -0.5, bow: 0.12, turn: -0.1, flare: 0.25 },
            { at: 0.4, sink: 0.1, bow: 0.04, turn: -0.04, flare: 0.35 },
            { at: 0.85, sink: 0.15, step: -0.5, bow: 0.14, turn: -0.12, flare: 0.25 },
        ],
    ],
};
