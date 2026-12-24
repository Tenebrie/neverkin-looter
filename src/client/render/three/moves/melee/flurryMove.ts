import type { MeleeGrip, WeaponMove } from '../moveTypes.ts';

/**
 * Three quick ones: high from the right, low from the left, and deep through the middle. They hit at 0, 0.25 and 0.5,
 * and skills that hit several times go by that.
 */
export const flurry: WeaponMove<MeleeGrip> = {
    body: [
        { at: -0.4, turn: -0.35, lean: 0, sink: 0.05, shift: -0.05, step: 0.1 },
        { at: 0, turn: 0.18, lean: 0.1, sink: 0.05, shift: 0.08, step: 0.3 },
        { at: 0.13, turn: 0.3, lean: 0.09, sink: 0.08, shift: 0.06, step: 0.32 },
        { at: 0.25, turn: 0.05, lean: 0.17, sink: 0.12, shift: 0.12, step: 0.42 },
        { at: 0.38, turn: -0.4, lean: 0.08, sink: 0.1, shift: 0.07, step: 0.44 },
        { at: 0.5, turn: 0.34, lean: 0.2, sink: 0.12, shift: 0.22, step: 0.6, flare: 0.1 },
        { at: 0.57, turn: 0.46, lean: 0.24, sink: 0.14, shift: 0.26, step: 0.64, flare: 0.25 },
        { at: 0.75, turn: 0.4, lean: 0.2, sink: 0.12, shift: 0.22, step: 0.6 },
    ],
    hands: {
        blade: [
            { at: -0.4, hand: [0, 0.48, 0.34], other: [0.28, 0.36, -0.22], yaw: 0, pitch: 0.1 },
            { at: 0, hand: [0.5, 0.56, 0.18], yaw: 0.12, pitch: 0.12 },
            { at: 0.13, hand: [0.2, 0.36, -0.08], yaw: 0, pitch: 0 },
            { at: 0.25, hand: [0.5, 0.28, 0], yaw: -0.2, pitch: -0.16 },
            { at: 0.38, hand: [-0.02, 0.4, 0.34], other: [0.26, 0.36, -0.24], yaw: 0, pitch: 0.05 },
            { at: 0.5, hand: [0.53, 0.44, 0.1], yaw: 0, pitch: 0 },
            { at: 0.57, hand: [0.58, 0.45, 0.06], other: [-0.28, 0.38, -0.4], yaw: 0, pitch: 0 },
            { at: 0.75, hand: [0.54, 0.43, 0.08], other: [-0.24, 0.34, -0.4], yaw: 0, pitch: 0.04 },
            ...[
                { at: 0, other: [0.02, 0.28, -0.38] as const },
                { at: -0.4, roll: 1.2 },
                { at: 0.75, roll: 1.2 },
            ],
        ],
        pole: [
            { at: -0.4, hand: [-0.24, 0.38, 0.28], yaw: 0, pitch: 0.06 },
            { at: 0, hand: [0.26, 0.44, 0.16], yaw: 0.14, pitch: 0.12 },
            { at: 0.13, hand: [-0.14, 0.34, 0.22], yaw: 0, pitch: -0.04 },
            { at: 0.25, hand: [0.28, 0.26, 0.1], yaw: -0.18, pitch: -0.14 },
            { at: 0.38, hand: [-0.28, 0.3, 0.27], yaw: 0, pitch: 0.02 },
            { at: 0.5, hand: [0.38, 0.34, 0.15], yaw: 0, pitch: 0.03 },
            { at: 0.57, hand: [0.46, 0.35, 0.13], yaw: 0, pitch: 0.02 },
            { at: 0.75, hand: [0.42, 0.34, 0.14], yaw: 0, pitch: 0.02 },
        ],
        // One, two, with either hand, and the third with all their weight.
        fist: [
            { at: -0.4, hand: [0.1, 0.46, 0.26], other: [0.32, 0.46, -0.12] },
            { at: 0, hand: [0.54, 0.54, 0.08], other: [0.12, 0.42, -0.22] },
            { at: 0.13, hand: [0.24, 0.46, 0.2], other: [0.12, 0.38, -0.22] },
            { at: 0.21, other: [0.56, 0.34, -0.04] },
            { at: 0.25, hand: [0.12, 0.44, 0.24] },
            { at: 0.38, hand: [0, 0.38, 0.3], other: [0.3, 0.42, -0.14] },
            { at: 0.5, hand: [0.55, 0.47, 0.08], other: [0, 0.34, -0.32] },
            { at: 0.57, hand: [0.59, 0.48, 0.05], other: [-0.12, 0.3, -0.36] },
            { at: 0.75, hand: [0.46, 0.44, 0.1], other: [-0.04, 0.32, -0.34] },
            // The left shoulder goes ahead with the left hand.
            ...[
                { at: -0.4, turn: -0.3 },
                { at: 0, turn: 0.28 },
                { at: 0.13, turn: 0 },
                { at: 0.21, turn: -0.42 },
                { at: 0.38, turn: -0.42 },
                { at: 0.5, turn: 0.34 },
                { at: 0.57, turn: 0.46 },
                { at: 0.75, turn: 0.36 },
            ],
        ],
        // Little cuts with the edge of the fan, to either side, and then all the way in.
        deck: [
            { at: -0.4, hand: [0.06, 0.52, 0.36], other: [0.3, 0.34, -0.2], yaw: -0.7, pitch: 0.3 },
            { at: 0, hand: [0.52, 0.54, 0.12], yaw: 0.05, pitch: 0.12 },
            { at: 0.13, hand: [0.32, 0.36, -0.14], yaw: 0.8, pitch: 0 },
            { at: 0.25, hand: [0.52, 0.32, 0.12], yaw: 0, pitch: -0.1 },
            {
                at: 0.38,
                hand: [0.06, 0.4, 0.36],
                other: [0.28, 0.36, -0.22],
                yaw: -0.4,
                pitch: 0.1,
            },
            { at: 0.5, hand: [0.54, 0.45, 0.1], yaw: 0, pitch: 0.04 },
            { at: 0.57, hand: [0.59, 0.46, 0.06], other: [-0.26, 0.34, -0.4], yaw: 0, pitch: 0 },
            { at: 0.75, hand: [0.54, 0.44, 0.08], other: [-0.22, 0.3, -0.4], yaw: 0, pitch: 0.08 },
            ...[
                { at: 0, other: [0.04, 0.26, -0.38] as const },
                { at: -0.4, roll: 1.57 },
                { at: 0.75, roll: 1.5 },
            ],
        ],
        needle: [
            { at: -0.4, hand: [0.04, 0.5, 0.32], other: [0.32, 0.4, -0.18], yaw: 0, pitch: 0 },
            { at: 0, hand: [0.52, 0.56, 0.18], yaw: 0.12, pitch: 0.05 },
            { at: 0.13, hand: [0.22, 0.38, -0.08], yaw: 0, pitch: -0.05 },
            { at: 0.25, hand: [0.53, 0.3, 0], yaw: -0.2, pitch: -0.12 },
            { at: 0.38, hand: [0, 0.44, 0.32], other: [0.3, 0.4, -0.2], yaw: 0, pitch: 0 },
            { at: 0.5, hand: [0.55, 0.47, 0.09], yaw: 0, pitch: 0 },
            { at: 0.57, hand: [0.59, 0.48, 0.05], other: [-0.28, 0.44, -0.4], yaw: 0, pitch: 0 },
            { at: 0.75, hand: [0.55, 0.46, 0.08], other: [-0.24, 0.4, -0.4], yaw: 0, pitch: 0 },
            { at: 0, other: [0.02, 0.32, -0.38] },
        ],
    },
};
