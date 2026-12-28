import type { RangedGrip, WeaponMove } from '../moveTypes.ts';

/** Quick, and ready for the next one. */
export const quickShot: WeaponMove<RangedGrip> = {
    throws: { what: 'needle', at: [0] },
    body: [
        { at: -0.3, turn: 0.1, shift: -0.02, step: 0.1 },
        { at: 0, turn: 0.22, lean: 0.03, sink: 0.02, shift: 0.05, step: 0.24 },
        { at: 0.1, turn: 0.18, lean: 0.03, sink: 0.03, shift: 0.05, step: 0.26 },
        { at: 0.45, turn: 0.18, lean: 0.02, sink: 0.03, shift: 0.04, step: 0.26 },
    ],
    hands: {
        // Up from the hip, and thrown up a little by the shot.
        handgun: [
            { at: -0.2, hand: [0.5, 0.5, 0.12], yaw: 0, pitch: 0, turn: 0.2 },
            { at: 0, hand: [0.54, 0.5, 0.1], yaw: 0, pitch: 0, turn: 0.22, shift: 0.05 },
            { at: 0.08, hand: [0.42, 0.57, 0.12], pitch: 0.5, turn: 0.08, lean: -0.05, shift: 0 },
            { at: 0.35, hand: [0.5, 0.5, 0.11], pitch: 0.04, turn: 0.18, lean: 0, shift: 0.03 },
            { at: 0.6, hand: [0.5, 0.49, 0.12], yaw: 0, pitch: 0, turn: 0.2 },
        ],
        // Levelled from the hip in both hands. It throws the muzzle up, and her shoulders and hips back.
        longGun: [
            { at: -0.3, hand: [0.2, 0.34, 0.24], yaw: 0.05, pitch: 0, both: 1 },
            { at: 0, hand: [0.24, 0.35, 0.22], yaw: 0, pitch: 0, both: 1 },
            { at: 0.07, hand: [0.1, 0.4, 0.28], yaw: 0.05, pitch: 0.42, both: 1 },
            { at: 0.38, hand: [0.2, 0.33, 0.24], yaw: 0, pitch: 0.05, both: 1 },
            { at: 0.6, hand: [0.2, 0.32, 0.24], yaw: 0, pitch: -0.02, both: 1 },
            ...[
                { at: -0.3, turn: -0.12, lean: 0.05, sink: 0.04, shift: 0, step: -0.2 },
                { at: 0, turn: -0.08, lean: 0.1, sink: 0.06, shift: 0.05, step: -0.28 },
                { at: 0.09, turn: -0.34, lean: -0.13, sink: 0.09, shift: -0.09, step: -0.34 },
                { at: 0.4, turn: -0.14, lean: 0.03, sink: 0.05, shift: -0.01, step: -0.3 },
            ],
        ],
        // A light swish: the head of the staff dips ahead.
        staff: [
            {
                at: -0.3,
                hand: [0.14, 0.34, 0.34],
                other: [0.24, 0.3, -0.24],
                yaw: -0.2,
                pitch: 1.75,
            },
            { at: 0, hand: [0.46, 0.42, 0.16], other: [0, 0.2, -0.38], yaw: 0, pitch: 0.65 },
            {
                at: 0.12,
                hand: [0.48, 0.4, 0.12],
                other: [-0.08, 0.2, -0.38],
                yaw: 0.05,
                pitch: 0.48,
            },
            { at: 0.4, hand: [0.42, 0.36, 0.18], other: [-0.04, 0.18, -0.36], yaw: 0, pitch: 0.75 },
            ...[
                { at: -0.3, turn: -0.28, lean: -0.03 },
                { at: 0, turn: 0.25, lean: 0.08 },
                { at: 0.12, turn: 0.32, lean: 0.1 },
                { at: 0.4, turn: 0.22, lean: 0.05 },
            ],
        ],
        // Flicked out from under the other arm, flat.
        deck: [
            {
                at: -0.35,
                hand: [0.24, 0.42, -0.16],
                other: [0.28, 0.3, -0.24],
                yaw: 1.6,
                pitch: 0.2,
            },
            { at: 0, hand: [0.52, 0.48, 0.1], other: [0.1, 0.28, -0.34], yaw: 0.15, pitch: 0.05 },
            { at: 0.1, hand: [0.54, 0.48, 0.24], other: [0.06, 0.26, -0.36], yaw: -0.4, pitch: 0 },
            { at: 0.4, hand: [0.46, 0.42, 0.26], other: [0.1, 0.26, -0.34], yaw: -0.3, pitch: 0.2 },
            ...[
                { at: -0.35, roll: 1.57, turn: 0.4 },
                { at: 0, turn: -0.05 },
                { at: 0.1, roll: 1.57, turn: -0.25 },
                { at: 0.4, roll: 1.3, turn: -0.2 },
            ],
        ],
        // Thrown past the ear with two fingers.
        needle: [
            { at: -0.35, hand: [0.06, 0.64, 0.28], other: [0.36, 0.42, -0.18], yaw: 0, pitch: 0.2 },
            { at: 0, hand: [0.5, 0.56, 0.12], other: [0.12, 0.3, -0.34], yaw: 0, pitch: 0 },
            { at: 0.1, hand: [0.57, 0.46, 0.08], other: [0.04, 0.26, -0.36], yaw: 0, pitch: -0.35 },
            { at: 0.4, hand: [0.46, 0.38, 0.12], other: [0.08, 0.26, -0.34], yaw: 0, pitch: -0.3 },
            ...[
                { at: -0.35, turn: -0.4, lean: -0.03 },
                { at: 0, turn: 0.18, lean: 0.06 },
                { at: 0.1, turn: 0.36, lean: 0.1 },
                { at: 0.4, turn: 0.26, lean: 0.06 },
            ],
        ],
    },
};

/** Everything at once, straight ahead, from both feet. */
export const powerShot: WeaponMove<RangedGrip> = {
    throws: { what: 'needle', at: [0] },
    body: [
        { at: -0.5, turn: -0.15, lean: -0.08, sink: 0.04, shift: -0.06, step: -0.2 },
        { at: 0, turn: 0.18, lean: 0.12, sink: 0.08, shift: 0.08, step: -0.3 },
        { at: 0.1, turn: 0.15, lean: 0.08, sink: 0.1, shift: 0.04, step: -0.34 },
        { at: 0.5, turn: 0.12, lean: 0.05, sink: 0.07, shift: 0.02, step: -0.34 },
    ],
    hands: {
        // Steadied with the other hand, and it kicks.
        handgun: [
            {
                at: -0.55,
                hand: [0.46, 0.54, 0.05],
                yaw: 0,
                pitch: 0,
                both: 1,
                turn: 0.12,
                lean: 0.04,
            },
            { at: 0, hand: [0.5, 0.54, 0.04], yaw: 0, pitch: 0, both: 1, turn: 0.12, lean: 0.08 },
            { at: 0.07, hand: [0.3, 0.64, 0.1], pitch: 0.8, both: 0.85, turn: -0.12, lean: -0.13 },
            { at: 0.5, hand: [0.4, 0.5, 0.08], pitch: 0.1, both: 0.8, turn: 0.08, lean: 0.02 },
            ...[
                { at: 0.07, shift: -0.08 },
                { at: 0.5, shift: 0 },
            ],
        ],
        // Pulled in under the arm with a wide stance, and pushed at them. Both barrels drive her back over her heels.
        longGun: [
            { at: -0.5, hand: [0.04, 0.44, 0.3], yaw: 0, pitch: -0.08, both: 1 },
            { at: 0, hand: [0.24, 0.35, 0.22], yaw: 0, pitch: 0, both: 1 },
            { at: 0.06, hand: [0.02, 0.46, 0.32], yaw: 0.1, pitch: 0.85, both: 1 },
            { at: 0.3, hand: [0.06, 0.4, 0.3], yaw: 0.05, pitch: 0.45, both: 1 },
            { at: 0.62, hand: [0.18, 0.32, 0.25], yaw: 0, pitch: 0, both: 1 },
            ...[
                { at: -0.5, turn: -0.2, lean: 0.12, sink: 0.12, shift: 0.02, step: -0.42 },
                { at: 0, turn: -0.1, lean: 0.2, sink: 0.14, shift: 0.09, step: -0.5 },
                { at: 0.08, turn: -0.5, lean: -0.32, sink: 0.12, shift: -0.2, step: -0.56 },
                { at: 0.3, turn: -0.38, lean: -0.18, sink: 0.17, shift: -0.15, step: -0.56 },
                { at: 0.65, turn: -0.14, lean: 0.04, sink: 0.08, shift: -0.02, step: -0.42 },
                { at: 0, rear: 0 },
                { at: 0.12, rear: 0.16 },
                { at: 0.45, rear: 0 },
            ],
        ],
        // Raised in both hands, and brought down to point at them.
        staff: [
            { at: -0.45, hand: [0.16, 0.62, 0.16], yaw: 0, pitch: 1.6, both: 1 },
            { at: 0, hand: [0.3, 0.42, 0.16], yaw: 0, pitch: 0.16, both: 1 },
            { at: 0.1, hand: [0.2, 0.43, 0.2], yaw: 0, pitch: 0.32, both: 1, lean: -0.03 },
            { at: 0.5, hand: [0.26, 0.38, 0.18], yaw: 0, pitch: 0.22, both: 1, lean: 0.03 },
        ],
        // From over the head with both hands, as one throws confetti at a wedding one hates.
        deck: [
            {
                at: -0.45,
                hand: [0.02, 0.98, 0.14],
                other: [0.02, 0.96, -0.14],
                yaw: 0.2,
                pitch: 1.9,
            },
            { at: 0, hand: [0.52, 0.58, 0.12], other: [0.52, 0.56, -0.12], yaw: 0, pitch: 0.2 },
            {
                at: 0.1,
                hand: [0.52, 0.36, 0.26],
                other: [0.5, 0.34, -0.26],
                yaw: -0.3,
                pitch: -0.4,
            },
            {
                at: 0.5,
                hand: [0.44, 0.32, 0.28],
                other: [0.42, 0.3, -0.28],
                yaw: -0.3,
                pitch: -0.1,
            },
            ...[
                { at: -0.45, roll: 1.2 },
                { at: 0.5, roll: 1.2 },
            ],
            ...[
                { at: 0, lean: 0.22 },
                { at: 0.1, lean: 0.28 },
                { at: 0.5, lean: 0.16 },
            ],
        ],
        // As one throws a javelin.
        needle: [
            {
                at: -0.45,
                hand: [-0.2, 0.72, 0.34],
                other: [0.42, 0.58, -0.16],
                yaw: 0,
                pitch: 0.25,
            },
            { at: 0, hand: [0.46, 0.64, 0.12], other: [0.08, 0.34, -0.36], yaw: 0, pitch: 0.02 },
            {
                at: 0.1,
                hand: [0.5, 0.34, -0.02],
                other: [-0.12, 0.24, -0.4],
                yaw: 0.1,
                pitch: -0.7,
            },
            {
                at: 0.5,
                hand: [0.36, 0.22, -0.04],
                other: [-0.1, 0.22, -0.38],
                yaw: 0.1,
                pitch: -0.8,
            },
            ...[
                { at: -0.45, turn: -0.65, lean: -0.1 },
                { at: 0, turn: 0.25, lean: 0.18 },
                { at: 0.1, turn: 0.6, lean: 0.3 },
                { at: 0.5, turn: 0.45, lean: 0.2 },
            ],
        ],
    },
};
