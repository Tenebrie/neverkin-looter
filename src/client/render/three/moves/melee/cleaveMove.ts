import type { MeleeGrip, WeaponMove } from '../moveTypes.ts';

/**
 * As wide as it gets, from far behind the right side to far behind the left one. They coil up low over the back foot, and all
 * of their weight goes around with it onto the front one. With a weapon in either hand, both cross in front of them.
 */
export const cleave: WeaponMove<MeleeGrip> = {
    body: [
        { at: -0.3, turn: -1.05, lean: 0.12, sink: 0.18, shift: -0.17, step: -0.2 },
        { at: 0, turn: 0.08, lean: 0.24, sink: 0.13, shift: 0.16, step: 0.52, flare: 0.25 },
        { at: 0.18, turn: 0.95, lean: 0.3, sink: 0.2, shift: 0.27, step: 0.66, flare: 0.5 },
        { at: 0.5, turn: 1.02, lean: 0.2, sink: 0.16, shift: 0.22, step: 0.62, flare: 0.2 },
    ],
    // They can't turn at the hips as far, so they go down on their front legs behind it.
    bodyOnFourLegs: [
        { at: -0.3, turn: -0.72, lean: -0.05, rear: 0.24, shift: -0.12 },
        { at: 0, turn: 0.1, lean: 0.2, rear: 0.05, shift: 0.14 },
        { at: 0.18, turn: 0.72, lean: 0.26, rear: -0.07, shift: 0.22 },
        { at: 0.5, turn: 0.74, lean: 0.16, rear: 0, shift: 0.16 },
    ],
    hands: {
        blade: [
            {
                at: -0.3,
                hand: [-0.16, 0.44, 0.5],
                other: [0.4, 0.42, -0.2],
                yaw: -2.2,
                pitch: 0.35,
            },
            { at: 0, hand: [0.52, 0.42, 0.16], other: [0.06, 0.26, -0.46], yaw: -0.2, pitch: 0.06 },
            { at: 0.18, hand: [0.36, 0.42, -0.34], other: [-0.24, 0.28, -0.46], yaw: 1.85 },
            {
                at: 0.5,
                hand: [0.28, 0.46, -0.36],
                other: [-0.26, 0.24, -0.42],
                yaw: 2.4,
                pitch: 0.2,
            },
            ...[
                { at: -0.3, roll: 1.57 },
                { at: 0.18, roll: 1.57 },
                { at: 0.5, roll: 1.4 },
            ],
        ],
        // With the shaft, in both hands and level, so that it takes along whoever stands there.
        pole: [
            { at: -0.3, hand: [-0.2, 0.4, 0.4], yaw: -1.6, pitch: 0.16, both: 1 },
            { at: 0, hand: [0.14, 0.36, 0.26], yaw: -0.15, pitch: 0.02, both: 1 },
            { at: 0.18, hand: [0.22, 0.34, 0.1], yaw: 1.45, pitch: 0, both: 1 },
            { at: 0.5, hand: [0.18, 0.36, 0.1], yaw: 1.7, pitch: 0.12, both: 1 },
        ],
        // The whole arm, stretched out.
        fist: [
            { at: -0.3, hand: [-0.16, 0.44, 0.52], other: [0.38, 0.44, -0.16] },
            { at: 0, hand: [0.54, 0.48, 0.16], other: [0.1, 0.34, -0.36] },
            { at: 0.18, hand: [0.36, 0.44, -0.32], other: [-0.12, 0.3, -0.42] },
            { at: 0.5, hand: [0.26, 0.4, -0.3], other: [-0.1, 0.3, -0.38] },
        ],
        deck: [
            {
                at: -0.3,
                hand: [-0.14, 0.46, 0.5],
                other: [0.4, 0.4, -0.18],
                yaw: -1.8,
                pitch: 0.4,
            },
            { at: 0, hand: [0.54, 0.44, 0.15], other: [0.06, 0.26, -0.42], yaw: -0.1, pitch: 0.08 },
            { at: 0.18, hand: [0.38, 0.42, -0.32], other: [-0.22, 0.28, -0.44], yaw: 1.6 },
            {
                at: 0.5,
                hand: [0.3, 0.44, -0.34],
                other: [-0.22, 0.24, -0.4],
                yaw: 2,
                pitch: 0.15,
            },
            ...[
                { at: -0.3, roll: 1.57 },
                { at: 0.18, roll: 1.57 },
                { at: 0.5, roll: 1.3 },
            ],
        ],
        needle: [
            {
                at: -0.3,
                hand: [-0.14, 0.46, 0.5],
                other: [0.4, 0.4, -0.18],
                yaw: -1.8,
                pitch: 0.2,
            },
            { at: 0, hand: [0.54, 0.44, 0.15], other: [0.06, 0.28, -0.42], yaw: -0.1, pitch: 0 },
            { at: 0.18, hand: [0.38, 0.42, -0.32], other: [-0.2, 0.28, -0.44], yaw: 1.5 },
            {
                at: 0.5,
                hand: [0.3, 0.42, -0.34],
                other: [-0.2, 0.24, -0.4],
                yaw: 1.9,
                pitch: 0.05,
            },
        ],
    },
};
