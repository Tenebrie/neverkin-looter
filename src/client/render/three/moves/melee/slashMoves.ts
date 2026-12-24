import type { MeleeGrip, WeaponMove } from '../moveTypes.ts';

/** From the right to the left, with the edge ahead. */
export const slash: WeaponMove<MeleeGrip> = {
    then: 'backslash',
    body: [
        { at: -0.35, turn: -0.65, lean: -0.03, sink: 0.03, shift: -0.06, step: 0.06 },
        { at: 0, turn: 0.1, lean: 0.1, sink: 0.05, shift: 0.09, step: 0.34 },
        { at: 0.16, turn: 0.62, lean: 0.12, sink: 0.07, shift: 0.12, step: 0.38, flare: 0.15 },
        { at: 0.45, turn: 0.6, lean: 0.08, sink: 0.05, shift: 0.1, step: 0.36 },
    ],
    hands: {
        blade: [
            { at: -0.35, hand: [0, 0.56, 0.42], other: [0.3, 0.34, -0.24], yaw: -1.5, pitch: 0.55 },
            { at: 0, hand: [0.48, 0.42, 0.16], other: [0.06, 0.2, -0.4], yaw: -0.25, pitch: 0.12 },
            { at: 0.16, hand: [0.42, 0.34, -0.24], other: [-0.18, 0.2, -0.4], yaw: 1.35 },
            { at: 0.45, hand: [0.37, 0.3, -0.27], other: [-0.2, 0.18, -0.38], yaw: 1.75, pitch: 0 },
            ...[
                { at: -0.35, roll: 1.57 },
                { at: 0.16, roll: 1.57 },
                { at: 0.45, roll: 1.3 },
            ],
        ],
        pole: [
            { at: -0.35, hand: [-0.12, 0.42, 0.38], yaw: -1.2, pitch: 0.25 },
            { at: 0, hand: [0.1, 0.36, 0.24], yaw: -0.2, pitch: 0.04 },
            { at: 0.18, hand: [0.18, 0.3, 0.14], yaw: 1.05, pitch: -0.04 },
            { at: 0.45, hand: [0.14, 0.28, 0.16], yaw: 1.15, pitch: 0 },
        ],
        // A hook, around from the side.
        fist: [
            { at: -0.35, hand: [0, 0.46, 0.46], other: [0.3, 0.44, -0.14] },
            { at: 0, hand: [0.48, 0.48, 0.12], other: [0.16, 0.4, -0.24] },
            { at: 0.16, hand: [0.38, 0.44, -0.2], other: [0.08, 0.34, -0.3] },
            { at: 0.45, hand: [0.26, 0.34, -0.06], other: [0.14, 0.36, -0.26] },
        ],
        // The fan opens on the way, and its edge does the work.
        deck: [
            { at: -0.35, hand: [0.02, 0.5, 0.44], other: [0.32, 0.3, -0.2], yaw: -1.2, pitch: 0.5 },
            { at: 0, hand: [0.52, 0.42, 0.14], other: [0.04, 0.2, -0.38], yaw: -0.1, pitch: 0.1 },
            { at: 0.16, hand: [0.42, 0.36, -0.25], other: [-0.2, 0.22, -0.4], yaw: 1.3 },
            {
                at: 0.45,
                hand: [0.37, 0.34, -0.28],
                other: [-0.2, 0.2, -0.38],
                yaw: 1.7,
                pitch: 0.1,
            },
            ...[
                { at: -0.35, roll: 1.57 },
                { at: 0.16, roll: 1.57 },
                { at: 0.45, roll: 1.2 },
            ],
        ],
        needle: [
            {
                at: -0.35,
                hand: [0.04, 0.54, 0.42],
                other: [0.3, 0.32, -0.24],
                yaw: -1.2,
                pitch: 0.3,
            },
            { at: 0, hand: [0.52, 0.42, 0.14], other: [0.04, 0.22, -0.38], yaw: -0.1, pitch: 0 },
            { at: 0.16, hand: [0.43, 0.36, -0.24], other: [-0.18, 0.24, -0.4], yaw: 1.2 },
            {
                at: 0.45,
                hand: [0.38, 0.34, -0.27],
                other: [-0.18, 0.22, -0.38],
                yaw: 1.5,
                pitch: 0,
            },
        ],
    },
};

/** Back again, from the left to the right. It begins where a slash ends. */
export const backslash: WeaponMove<MeleeGrip> = {
    then: 'slash',
    body: [
        { at: -0.35, turn: 0.7, lean: 0.04, sink: 0.07, shift: 0.02, step: 0.34 },
        { at: 0, turn: 0, lean: 0.12, sink: 0.05, shift: 0.1, step: 0.36 },
        { at: 0.16, turn: -0.5, lean: 0.08, sink: 0.05, shift: 0.1, step: 0.36, flare: 0.15 },
        { at: 0.45, turn: -0.52, lean: 0.04, sink: 0.04, shift: 0.05, step: 0.32 },
    ],
    hands: {
        blade: [
            {
                at: -0.35,
                hand: [0.36, 0.44, -0.28],
                other: [0.02, 0.24, -0.36],
                yaw: 1.95,
                pitch: 0.3,
            },
            { at: 0, hand: [0.5, 0.44, 0.08], other: [0.04, 0.26, -0.4], yaw: 0.25, pitch: 0.12 },
            { at: 0.16, hand: [0.34, 0.46, 0.44], other: [0.16, 0.26, -0.38], yaw: -1.15 },
            { at: 0.45, hand: [0.2, 0.44, 0.48], other: [0.2, 0.26, -0.34], yaw: -1.5, pitch: 0.3 },
            ...[
                { at: -0.35, roll: -1.57 },
                { at: 0.16, roll: -1.57 },
                { at: 0.45, roll: -1.2 },
            ],
        ],
        pole: [
            { at: -0.35, hand: [0.16, 0.3, 0.16], yaw: 1.3, pitch: 0.12 },
            { at: 0, hand: [0.12, 0.34, 0.22], yaw: 0.2, pitch: 0.04 },
            { at: 0.18, hand: [-0.04, 0.36, 0.34], yaw: -0.95, pitch: 0 },
            { at: 0.45, hand: [-0.08, 0.36, 0.36], yaw: -1.05, pitch: 0.08 },
        ],
        // The back of the hand.
        fist: [
            { at: -0.35, hand: [0.36, 0.46, -0.26], other: [0.12, 0.36, -0.3] },
            { at: 0, hand: [0.5, 0.48, 0.1], other: [0.18, 0.4, -0.24] },
            { at: 0.16, hand: [0.34, 0.46, 0.44], other: [0.22, 0.42, -0.2] },
            { at: 0.45, hand: [0.2, 0.38, 0.42], other: [0.24, 0.42, -0.18] },
        ],
        deck: [
            {
                at: -0.35,
                hand: [0.36, 0.42, -0.28],
                other: [-0.06, 0.24, -0.38],
                yaw: 1.9,
                pitch: 0.2,
            },
            { at: 0, hand: [0.52, 0.44, 0.1], other: [0.06, 0.26, -0.38], yaw: 0.2, pitch: 0.1 },
            { at: 0.16, hand: [0.36, 0.46, 0.44], other: [0.2, 0.28, -0.34], yaw: -1 },
            {
                at: 0.45,
                hand: [0.24, 0.44, 0.46],
                other: [0.24, 0.28, -0.3],
                yaw: -1.3,
                pitch: 0.3,
            },
            ...[
                { at: -0.35, roll: -1.57 },
                { at: 0.16, roll: -1.57 },
                { at: 0.45, roll: -1.1 },
            ],
        ],
        needle: [
            { at: -0.35, hand: [0.36, 0.44, -0.28], other: [0, 0.24, -0.38], yaw: 1.6, pitch: 0.1 },
            { at: 0, hand: [0.52, 0.44, 0.1], other: [0.06, 0.26, -0.38], yaw: 0.2, pitch: 0 },
            { at: 0.16, hand: [0.36, 0.46, 0.44], other: [0.2, 0.28, -0.34], yaw: -0.9 },
            {
                at: 0.45,
                hand: [0.24, 0.42, 0.46],
                other: [0.24, 0.28, -0.3],
                yaw: -1.2,
                pitch: 0.1,
            },
        ],
    },
};
