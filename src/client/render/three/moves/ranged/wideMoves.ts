import type { RangedGrip, WeaponMove } from '../moveTypes.ts';

/** From one side to the other, so that it reaches all of them: from the right to the left. */
export const wideShot: WeaponMove<RangedGrip> = {
    then: 'wideShotBack',
    throws: { what: 'needle', at: [0] },
    body: [
        { at: -0.3, turn: -0.48, sink: 0.03, shift: -0.05, step: 0.08 },
        { at: 0, turn: 0.1, lean: 0.05, sink: 0.05, shift: 0.05, step: 0.3 },
        { at: 0.22, turn: 0.55, lean: 0.06, sink: 0.06, shift: 0.08, step: 0.34, flare: 0.15 },
        { at: 0.5, turn: 0.48, lean: 0.03, sink: 0.05, shift: 0.06, step: 0.32 },
    ],
    hands: {
        // One shot after another on the way across, each with its own kick.
        handgun: [
            { at: -0.3, hand: [0.46, 0.46, 0.3], other: [0.24, 0.3, -0.26], yaw: -0.8, pitch: 0 },
            { at: 0, hand: [0.53, 0.48, 0.26], yaw: -0.4, pitch: 0.03 },
            { at: 0.05, hand: [0.42, 0.55, 0.22], pitch: 0.42 },
            { at: 0.16, hand: [0.54, 0.5, 0.14], yaw: 0.15, pitch: 0.03 },
            { at: 0.21, hand: [0.42, 0.58, 0.12], pitch: 0.5 },
            { at: 0.32, hand: [0.52, 0.52, 0.03], yaw: 0.7, pitch: 0.03 },
            { at: 0.37, hand: [0.4, 0.61, 0.04], pitch: 0.58 },
            { at: 0.6, hand: [0.5, 0.46, 0.01], other: [-0.1, 0.2, -0.38], yaw: 0.75, pitch: 0 },
            ...[
                { at: -0.3, turn: -0.48 },
                { at: 0, turn: -0.2 },
                { at: 0.16, turn: 0.12 },
                { at: 0.32, turn: 0.45 },
                { at: 0.6, turn: 0.45 },
            ],
        ],
        // Swept across from the hip. The chest takes it round.
        longGun: [
            { at: -0.3, hand: [0.16, 0.34, 0.3], yaw: -0.65, pitch: 0, both: 1 },
            { at: 0, hand: [0.22, 0.35, 0.25], yaw: -0.3, pitch: 0.02, both: 1 },
            { at: 0.08, hand: [0.14, 0.38, 0.26], pitch: 0.24 },
            { at: 0.26, hand: [0.24, 0.35, 0.18], yaw: 0.4, pitch: 0.04 },
            { at: 0.36, hand: [0.17, 0.37, 0.18], yaw: 0.55, pitch: 0.2 },
            { at: 0.6, hand: [0.22, 0.33, 0.17], yaw: 0.55, pitch: 0, both: 1 },
            ...[
                { at: -0.3, turn: -0.5 },
                { at: 0, turn: -0.3 },
                { at: 0.3, turn: 0.3 },
                { at: 0.6, turn: 0.32 },
            ],
        ],
        staff: [
            {
                at: -0.3,
                hand: [0.2, 0.42, 0.44],
                other: [0.28, 0.32, -0.24],
                yaw: -1.3,
                pitch: 0.7,
            },
            {
                at: 0,
                hand: [0.46, 0.42, 0.16],
                other: [0.04, 0.24, -0.38],
                yaw: -0.15,
                pitch: 0.42,
            },
            { at: 0.22, hand: [0.34, 0.4, -0.2], other: [-0.16, 0.2, -0.38], yaw: 1.2, pitch: 0.5 },
            {
                at: 0.5,
                hand: [0.3, 0.38, -0.2],
                other: [-0.16, 0.18, -0.36],
                yaw: 1.2,
                pitch: 0.65,
            },
        ],
        deck: [
            {
                at: -0.3,
                hand: [0.18, 0.46, 0.48],
                other: [0.28, 0.32, -0.22],
                yaw: -1.4,
                pitch: 0.3,
            },
            { at: 0, hand: [0.52, 0.46, 0.14], other: [0.08, 0.26, -0.36], yaw: -0.15, pitch: 0.1 },
            {
                at: 0.22,
                hand: [0.36, 0.44, -0.24],
                other: [-0.14, 0.24, -0.4],
                yaw: 1.2,
                pitch: 0.1,
            },
            {
                at: 0.5,
                hand: [0.28, 0.42, -0.26],
                other: [-0.14, 0.22, -0.38],
                yaw: 1.5,
                pitch: 0.3,
            },
            ...[
                { at: -0.3, roll: 1.57 },
                { at: 0.5, roll: 1.2 },
            ],
        ],
        needle: [
            {
                at: -0.3,
                hand: [0.04, 0.54, 0.46],
                other: [0.32, 0.36, -0.2],
                yaw: -0.9,
                pitch: 0.1,
            },
            { at: 0, hand: [0.52, 0.5, 0.14], other: [0.08, 0.28, -0.36], yaw: -0.1, pitch: 0 },
            {
                at: 0.22,
                hand: [0.38, 0.42, -0.24],
                other: [-0.14, 0.26, -0.4],
                yaw: 1,
                pitch: -0.1,
            },
            { at: 0.5, hand: [0.3, 0.38, -0.26], other: [-0.12, 0.24, -0.38], yaw: 1.1, pitch: 0 },
        ],
    },
};

/** Back again. It begins where the other one ends. */
export const wideShotBack: WeaponMove<RangedGrip> = {
    then: 'wideShot',
    throws: { what: 'needle', at: [0] },
    body: [
        { at: -0.3, turn: 0.6, sink: 0.05, shift: 0.02, step: 0.32 },
        { at: 0, turn: 0, lean: 0.06, sink: 0.05, shift: 0.06, step: 0.32 },
        { at: 0.22, turn: -0.5, lean: 0.04, sink: 0.05, shift: 0.05, step: 0.32, flare: 0.15 },
        { at: 0.5, turn: -0.46, lean: 0.02, sink: 0.04, shift: 0.03, step: 0.3 },
    ],
    hands: {
        // One shot after another on the way across, each with its own kick.
        handgun: [
            { at: -0.3, hand: [0.47, 0.46, 0.05], other: [-0.06, 0.2, -0.38], yaw: 0.85, pitch: 0 },
            { at: 0, hand: [0.53, 0.48, 0.08], yaw: 0.4, pitch: 0.03 },
            { at: 0.05, hand: [0.42, 0.55, 0.12], pitch: 0.42 },
            { at: 0.16, hand: [0.54, 0.5, 0.17], yaw: -0.1, pitch: 0.03 },
            { at: 0.21, hand: [0.42, 0.58, 0.19], pitch: 0.5 },
            { at: 0.32, hand: [0.53, 0.52, 0.26], yaw: -0.6, pitch: 0.03 },
            { at: 0.37, hand: [0.41, 0.61, 0.26], pitch: 0.58 },
            { at: 0.6, hand: [0.5, 0.46, 0.28], other: [0.2, 0.26, -0.3], yaw: -0.65, pitch: 0 },
            ...[
                { at: -0.3, turn: 0.6 },
                { at: 0, turn: 0.25 },
                { at: 0.16, turn: -0.08 },
                { at: 0.32, turn: -0.4 },
                { at: 0.6, turn: -0.4 },
            ],
        ],
        longGun: [
            { at: -0.3, hand: [0.22, 0.34, 0.17], yaw: 0.65, pitch: 0, both: 1 },
            { at: 0, hand: [0.24, 0.35, 0.18], yaw: 0.35, pitch: 0.02, both: 1 },
            { at: 0.08, hand: [0.16, 0.38, 0.2], pitch: 0.24 },
            { at: 0.26, hand: [0.22, 0.35, 0.25], yaw: -0.3, pitch: 0.04 },
            { at: 0.36, hand: [0.14, 0.37, 0.28], yaw: -0.5, pitch: 0.2 },
            { at: 0.6, hand: [0.16, 0.33, 0.29], yaw: -0.5, pitch: 0, both: 1 },
            ...[
                { at: -0.3, turn: 0.4 },
                { at: 0, turn: 0.2 },
                { at: 0.3, turn: -0.35 },
                { at: 0.6, turn: -0.4 },
            ],
        ],
        staff: [
            { at: -0.3, hand: [0.3, 0.38, -0.2], other: [-0.1, 0.2, -0.38], yaw: 1.3, pitch: 0.7 },
            { at: 0, hand: [0.48, 0.42, 0.12], other: [0.04, 0.24, -0.38], yaw: 0.15, pitch: 0.42 },
            {
                at: 0.22,
                hand: [0.3, 0.42, 0.42],
                other: [0.18, 0.28, -0.32],
                yaw: -1.1,
                pitch: 0.5,
            },
            { at: 0.5, hand: [0.24, 0.4, 0.42], other: [0.22, 0.28, -0.3], yaw: -1.1, pitch: 0.7 },
        ],
        deck: [
            {
                at: -0.3,
                hand: [0.26, 0.42, -0.26],
                other: [-0.06, 0.24, -0.38],
                yaw: 1.8,
                pitch: 0.2,
            },
            { at: 0, hand: [0.53, 0.46, 0.1], other: [0.08, 0.28, -0.36], yaw: 0.2, pitch: 0.1 },
            { at: 0.22, hand: [0.36, 0.46, 0.44], other: [0.22, 0.32, -0.3], yaw: -1, pitch: 0.1 },
            { at: 0.5, hand: [0.26, 0.42, 0.46], other: [0.26, 0.3, -0.28], yaw: -1.2, pitch: 0.3 },
            ...[
                { at: -0.3, roll: 1.57 },
                { at: 0.5, roll: 1.3 },
            ],
        ],
        needle: [
            {
                at: -0.3,
                hand: [0.24, 0.48, -0.28],
                other: [-0.06, 0.26, -0.38],
                yaw: 1.3,
                pitch: 0,
            },
            { at: 0, hand: [0.53, 0.48, 0.1], other: [0.08, 0.28, -0.36], yaw: 0.1, pitch: 0 },
            { at: 0.22, hand: [0.38, 0.46, 0.44], other: [0.22, 0.32, -0.3], yaw: -0.9, pitch: 0 },
            { at: 0.5, hand: [0.28, 0.4, 0.44], other: [0.24, 0.3, -0.28], yaw: -1, pitch: 0 },
        ],
    },
};
