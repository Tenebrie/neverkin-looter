import type { RangedGrip, WeaponMove } from '../moveTypes.ts';

/** Down on the knee under the weapon, and level along the ground. It stays aimed for a moment. */
export const lowShot: WeaponMove<RangedGrip> = {
    throws: { what: 'needle', at: [0] },
    body: [
        { at: -0.45, turn: -0.1, lean: 0.1, sink: 0.2, shift: 0, step: -0.55, legs: 0.6 },
        { at: 0, turn: 0.1, lean: 0.24, sink: 0.36, shift: 0.06, step: -0.78, legs: 1 },
        { at: 0.12, turn: 0.06, lean: 0.18, sink: 0.38, shift: 0.03, step: -0.78 },
        { at: 0.65, turn: 0.1, lean: 0.22, sink: 0.36, shift: 0.05, step: -0.78, legs: 1 },
        { at: 0, flare: 0.25 },
        { at: 0.4, flare: 0 },
    ],
    hands: {
        // Up in front of the eyes in both hands, with the elbow over the knee that is up.
        handgun: [
            { at: -0.45, hand: [0.4, 0.5, 0.12], other: [0.3, 0.36, -0.2], both: 0.6 },
            { at: 0, hand: [0.48, 0.54, 0.05], other: [0.36, 0.2, -0.2], both: 1 },
            { at: 0.07, hand: [0.36, 0.62, 0.08], both: 1 },
            { at: 0.32, hand: [0.46, 0.54, 0.05], both: 1 },
            { at: 0.7, hand: [0.46, 0.53, 0.05], other: [0.36, 0.2, -0.2], both: 1 },
            ...[
                { at: -0.4, yaw: 0, pitch: 0 },
                { at: 0, pitch: 0 },
                { at: 0.1, pitch: 0.45 },
                { at: 0.4, pitch: 0.02 },
                { at: 0.75, yaw: 0, pitch: 0 },
            ],
            ...[
                { at: 0, turn: 0.1, lean: 0.24 },
                { at: 0.08, turn: -0.04, lean: 0.08 },
                { at: 0.35, turn: 0.09, lean: 0.21 },
                { at: 0.7, turn: 0.1, lean: 0.22 },
            ],
        ],
        // Level over the knee that is up.
        longGun: [
            { at: -0.45, hand: [0.18, 0.36, 0.26], yaw: 0, pitch: 0.05, both: 1 },
            { at: 0, hand: [0.24, 0.36, 0.22], yaw: 0, pitch: 0, both: 1 },
            { at: 0.08, hand: [0.1, 0.42, 0.28], yaw: 0.05, pitch: 0.4, both: 1 },
            { at: 0.35, hand: [0.22, 0.36, 0.23], yaw: 0, pitch: 0.03, both: 1 },
            { at: 0.7, hand: [0.22, 0.35, 0.23], yaw: 0, pitch: 0, both: 1 },
            ...[
                { at: 0, turn: -0.06, lean: 0.22 },
                { at: 0.09, turn: -0.24, lean: 0.04 },
                { at: 0.36, turn: -0.08, lean: 0.18 },
                { at: 0.7, turn: -0.06, lean: 0.2 },
            ],
        ],
        // Levelled at the hip in both hands.
        staff: [
            { at: -0.45, hand: [0.2, 0.34, 0.36], yaw: 0, pitch: 0.9, both: 1 },
            { at: 0, hand: [0.38, 0.27, 0.34], yaw: 0, pitch: 0.02, both: 1 },
            { at: 0.1, hand: [0.27, 0.3, 0.36], yaw: 0, pitch: 0.16, both: 1 },
            { at: 0.35, hand: [0.36, 0.27, 0.34], yaw: 0, pitch: 0.04, both: 1 },
            { at: 0.7, hand: [0.36, 0.27, 0.34], yaw: 0, pitch: 0.02, both: 1 },
            // A dress stays below the end of it.
            { at: 0, flare: 0 },
        ],
        // Skipped over the ground from the side, like a flat stone over water.
        deck: [
            { at: -0.4, hand: [-0.06, 0.22, 0.48], other: [0.3, 0.32, -0.22], yaw: -1.3, pitch: 0 },
            { at: 0, hand: [0.5, 0.26, 0.14], other: [-0.06, 0.28, -0.44], yaw: 0, pitch: 0 },
            { at: 0.12, hand: [0.49, 0.29, 0.13], other: [-0.12, 0.28, -0.48], yaw: 0.3 },
            {
                at: 0.65,
                hand: [0.48, 0.28, 0.12],
                other: [-0.06, 0.24, -0.46],
                yaw: 0.1,
                pitch: 0.05,
            },
            ...[
                { at: -0.4, roll: 1.57, turn: -0.45 },
                { at: 0, turn: 0.15 },
                { at: 0.12, turn: 0.2 },
                { at: 0.65, roll: 1.57, turn: 0.18 },
            ],
        ],
        // From beside the hip, with the arm long and low.
        needle: [
            { at: -0.4, hand: [-0.2, 0.24, 0.44], other: [0.36, 0.34, -0.2], yaw: 0, pitch: 0.05 },
            { at: 0, hand: [0.5, 0.28, 0.14], other: [-0.06, 0.28, -0.44], yaw: 0, pitch: 0 },
            { at: 0.12, hand: [0.52, 0.32, 0.08], other: [-0.16, 0.28, -0.44], yaw: 0.1 },
            {
                at: 0.65,
                hand: [0.48, 0.29, 0.12],
                other: [-0.1, 0.24, -0.42],
                yaw: 0,
                pitch: -0.05,
            },
            ...[
                { at: -0.4, turn: -0.5 },
                { at: 0, turn: 0.15 },
                { at: 0.12, turn: 0.28 },
                { at: 0.65, turn: 0.18 },
            ],
        ],
    },
};
