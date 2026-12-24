import type { FreeMove } from '../moveTypes.ts';

/** A card from the other hand, and a flick of the wrist straight ahead. */
export const deal: FreeMove = {
    moments: [
        { at: -0.45, hand: [0.27, 0.36, -0.12], turn: 0.36, lean: 0.02, shift: -0.02, step: 0.06 },
        {
            at: 0,
            hand: [0.46, 0.46, 0.04],
            turn: -0.05,
            lean: 0.06,
            sink: 0.03,
            shift: 0.05,
            step: 0.22,
        },
        {
            at: 0.14,
            hand: [0.56, 0.48, 0.15],
            turn: -0.4,
            lean: 0.06,
            sink: 0.03,
            shift: 0.07,
            step: 0.24,
        },
        { at: 0.45, hand: [0.5, 0.45, 0.18], turn: -0.36, lean: 0.03, shift: 0.05, step: 0.22 },
        ...[
            { at: -0.4, rear: 0.2 },
            { at: -0.15, rear: 0.24 },
            { at: 0.14, rear: 0 },
        ],
    ],
};

/** A wide sweep with a whole hand of cards, from her left to her right. */
export const flourish: FreeMove = {
    moments: [
        { at: -0.45, hand: [0.3, 0.4, -0.38], turn: 0.55, lean: 0.02, sink: 0.04, step: 0.08 },
        { at: 0, hand: [0.46, 0.46, -0.02], other: [0.24, 0.29, -0.24], turn: 0.1, lean: 0.08 },
        { at: 0.18, hand: [0.34, 0.5, 0.42], other: [0.12, 0.3, -0.36], turn: -0.52, lean: 0.04 },
        { at: 0.45, hand: [0.26, 0.5, 0.46], other: [0.12, 0.3, -0.36], turn: -0.56, lean: 0 },
        ...[
            { at: 0, sink: 0.05, shift: 0.06, step: 0.3, flare: 0.1 },
            { at: 0.18, sink: 0.04, shift: 0.06, step: 0.34, flare: 0.3 },
            { at: 0.45, sink: 0.02, shift: 0.03, step: 0.32 },
        ],
    ],
};
