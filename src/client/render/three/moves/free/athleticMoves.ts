import type { FreeMove } from '../moveTypes.ts';

/** A spear over the shoulder, thrown with the whole body. Four legs rear up for it. */
export const toss: FreeMove = {
    throws: { what: 'pole', at: [0] },
    moments: [
        { at: -0.35, hand: [-0.22, 0.76, 0.32], other: [0.46, 0.6, -0.14], yaw: 0, pitch: 0.14 },
        { at: -0.1, hand: [-0.2, 0.78, 0.32], other: [0.44, 0.58, -0.16], yaw: 0, pitch: 0.12 },
        { at: 0, hand: [0.36, 0.78, 0.16], other: [0.16, 0.36, -0.34], yaw: 0, pitch: 0.02 },
        { at: 0.12, hand: [0.5, 0.36, -0.02], other: [-0.1, 0.22, -0.4], yaw: 0, pitch: -0.4 },
        { at: 0.5, hand: [0.34, 0.2, -0.02], other: [-0.08, 0.2, -0.38], yaw: 0, pitch: -0.3 },
        ...[
            { at: -0.35, turn: -0.62, lean: -0.16, shift: -0.12, sink: 0.05, step: -0.3 },
            { at: -0.1, turn: -0.6, lean: -0.14, shift: -0.08, sink: 0.05, step: -0.5 },
            { at: 0, turn: 0.3, lean: 0.14, shift: 0.12, sink: 0.05, step: -0.52, flare: 0.15 },
            { at: 0.12, turn: 0.65, lean: 0.32, shift: 0.22, sink: 0.1, step: -0.52, flare: 0.25 },
            { at: 0.5, turn: 0.45, lean: 0.2, shift: 0.16, sink: 0.07, step: -0.5 },
        ],
        ...[
            { at: -0.4, rear: 0.3 },
            { at: -0.08, rear: 0.45 },
            { at: 0.12, rear: 0.3 },
            { at: 0.5, rear: 0 },
        ],
    ],
};

/** Around with the back to them, and a kick that sends them flying. Then all the way around. */
export const kick: FreeMove = {
    moments: [
        {
            at: -0.3,
            hand: [0.3, 0.36, 0.22],
            other: [0.3, 0.38, -0.2],
            spin: 0.47,
            raise: 0.55,
            knee: 1.5,
        },
        {
            at: 0,
            hand: [0.36, 0.3, 0.3],
            other: [0.34, 0.3, -0.32],
            spin: 0.5,
            raise: -1.45,
            knee: 0.05,
        },
        {
            at: 0.35,
            hand: [0.36, 0.3, 0.3],
            other: [0.34, 0.3, -0.32],
            spin: 0.52,
            raise: -1.4,
            knee: 0.1,
        },
        {
            at: 0.7,
            hand: [0.22, 0.24, 0.3],
            other: [0.2, 0.26, -0.3],
            spin: 0.88,
            raise: -0.1,
            knee: 0.4,
        },
        ...[
            { at: -0.3, sink: 0.08, lean: 0.18, legs: 1, rear: -0.08, flare: 0.1 },
            { at: 0, sink: 0.05, lean: 0.62, shift: 0.1, rear: -0.62, flare: 0.35 },
            { at: 0.35, sink: 0.05, lean: 0.58, shift: 0.1, rear: -0.56, flare: 0.2, legs: 1 },
            { at: 0.7, sink: 0.06, lean: 0.12, rear: 0, legs: 0.6 },
            { at: 0.95, spin: 1, raise: 0, knee: 0 },
        ],
    ],
};

/** Through the air, one leg ahead and the other one far behind. */
export const leap: FreeMove = {
    moments: [
        { at: -0.4, sink: 0.12, lean: 0.12, legs: 1 },
        { at: 0, hand: [-0.2, 0.3, 0.42], other: [0.36, 0.5, -0.32], sink: 0.06, lean: 0.16 },
        { at: 0.15, hand: [-0.3, 0.4, 0.42], other: [0.42, 0.56, -0.3], sink: 0.16, lean: 0.1 },
        { at: 0.75, hand: [-0.2, 0.36, 0.46], other: [0.3, 0.48, -0.38], sink: 0.14, lean: 0.08 },
        { at: 0.95, hand: [0, 0.22, 0.42], other: [0.16, 0.26, -0.4], sink: 0.16, lean: 0.16 },
        ...[
            { at: 0, step: 0.3, raise: -0.4, knee: 0.5, legs: 1, flare: 0.2 },
            { at: 0.15, step: 0.6, raise: -1, knee: 0.55, flare: 0.5 },
            { at: 0.7, step: 0.55, raise: -0.7, knee: 0.7, flare: 0.6 },
            { at: 0.95, step: 0.3, raise: -0.1, knee: 0.3, legs: 0.8, flare: 0.3 },
        ],
    ],
};
