import type { MeleeGrip, WeaponMove } from '../moveTypes.ts';

/** From low behind the hip up through them and over the other shoulder, uncoiling onto the toes. */
export const risingCut: WeaponMove<MeleeGrip> = {
    then: 'risingCutBack',
    body: [
        { at: -0.35, turn: -0.6, lean: 0.24, sink: 0.2, shift: -0.07, step: 0.12 },
        { at: 0, turn: 0.12, lean: 0.06, sink: 0.07, shift: 0.1, step: 0.36, flare: 0.1 },
        { at: 0.18, turn: 0.5, lean: -0.14, sink: 0, shift: 0.14, step: 0.3, flare: 0.35 },
        { at: 0.45, turn: 0.44, lean: -0.12, sink: 0, shift: 0.12, step: 0.28, flare: 0.2 },
        ...[
            { at: 0, rise: 0 },
            { at: 0.2, rise: 0.07 },
            { at: 0.45, rise: 0.05 },
            { at: 0.75, rise: 0 },
        ],
    ],
    hands: {
        blade: [
            {
                at: -0.35,
                hand: [-0.14, 0.22, 0.46],
                other: [0.32, 0.3, -0.2],
                yaw: -1.95,
                pitch: -0.75,
            },
            { at: 0, hand: [0.5, 0.42, 0.14], other: [0.04, 0.2, -0.38], yaw: -0.1, pitch: 0.05 },
            {
                at: 0.18,
                hand: [0.34, 0.88, -0.14],
                other: [-0.2, 0.2, -0.4],
                yaw: 0.9,
                pitch: 1.05,
            },
            {
                at: 0.45,
                hand: [0.26, 0.88, -0.2],
                other: [-0.18, 0.2, -0.38],
                yaw: 1.3,
                pitch: 1.1,
            },
            ...[
                { at: -0.35, roll: 2.1 },
                { at: 0.18, roll: 2.1 },
                { at: 0.45, roll: 1.9 },
            ],
        ],
        pole: [
            { at: -0.35, hand: [-0.05, 0.52, 0.34], yaw: -0.95, pitch: -0.62 },
            { at: 0, hand: [0.14, 0.36, 0.22], yaw: -0.1, pitch: -0.02 },
            { at: 0.18, hand: [0.3, 0.5, 0.16], yaw: 0.5, pitch: 0.95 },
            { at: 0.45, hand: [0.28, 0.5, 0.18], yaw: 0.6, pitch: 1 },
        ],
        // The back of the hand, with a long arm.
        fist: [
            { at: -0.35, hand: [-0.22, 0.04, 0.42], other: [0.32, 0.4, -0.16] },
            { at: 0, hand: [0.5, 0.42, 0.12], other: [0.06, 0.3, -0.34] },
            { at: 0.18, hand: [0.32, 0.92, -0.06], other: [-0.14, 0.22, -0.4] },
            { at: 0.45, hand: [0.24, 0.88, -0.08], other: [-0.12, 0.22, -0.38] },
        ],
        deck: [
            {
                at: -0.35,
                hand: [-0.14, 0.18, 0.46],
                other: [0.32, 0.32, -0.18],
                yaw: -1.8,
                pitch: -0.75,
            },
            { at: 0, hand: [0.52, 0.42, 0.12], other: [0.04, 0.22, -0.38], yaw: -0.1, pitch: 0.1 },
            { at: 0.18, hand: [0.32, 0.92, -0.1], other: [-0.2, 0.22, -0.4], yaw: 0.8, pitch: 1 },
            {
                at: 0.45,
                hand: [0.24, 0.92, -0.12],
                other: [-0.18, 0.22, -0.38],
                yaw: 1.1,
                pitch: 1.1,
            },
            ...[
                { at: -0.35, roll: 2.1 },
                { at: 0.18, roll: 2.1 },
                { at: 0.45, roll: 1.9 },
            ],
        ],
        needle: [
            {
                at: -0.35,
                hand: [-0.14, 0.18, 0.46],
                other: [0.32, 0.32, -0.2],
                yaw: -1.8,
                pitch: -0.75,
            },
            { at: 0, hand: [0.52, 0.42, 0.12], other: [0.04, 0.22, -0.38], yaw: -0.1, pitch: 0.1 },
            { at: 0.18, hand: [0.32, 0.92, -0.1], other: [-0.2, 0.22, -0.4], yaw: 0.8, pitch: 1 },
            {
                at: 0.45,
                hand: [0.24, 0.92, -0.12],
                other: [-0.18, 0.22, -0.38],
                yaw: 1.1,
                pitch: 1.1,
            },
        ],
    },
};

/** Up again from the other hip. It begins on the side where a rising cut ends. */
export const risingCutBack: WeaponMove<MeleeGrip> = {
    then: 'risingCut',
    body: [
        { at: -0.35, turn: 0.62, lean: 0.24, sink: 0.2, shift: 0, step: 0.26 },
        { at: 0, turn: 0, lean: 0.06, sink: 0.07, shift: 0.1, step: 0.34, flare: 0.1 },
        { at: 0.18, turn: -0.42, lean: -0.13, sink: 0, shift: 0.12, step: 0.28, flare: 0.35 },
        { at: 0.45, turn: -0.4, lean: -0.11, sink: 0, shift: 0.09, step: 0.26, flare: 0.2 },
        ...[
            { at: 0, rise: 0 },
            { at: 0.2, rise: 0.07 },
            { at: 0.45, rise: 0.05 },
            { at: 0.75, rise: 0 },
        ],
    ],
    hands: {
        blade: [
            {
                at: -0.35,
                hand: [0.26, 0.26, -0.3],
                other: [-0.1, 0.3, -0.38],
                yaw: 1.7,
                pitch: -0.6,
            },
            { at: 0, hand: [0.5, 0.42, 0.08], other: [0.04, 0.24, -0.4], yaw: 0.15, pitch: 0.05 },
            { at: 0.18, hand: [0.2, 0.9, 0.36], other: [0.2, 0.2, -0.36], yaw: -1.15, pitch: 0.8 },
            { at: 0.45, hand: [0.1, 0.9, 0.38], other: [0.2, 0.2, -0.34], yaw: -1.5, pitch: 0.95 },
            ...[
                { at: -0.35, roll: -2 },
                { at: 0.18, roll: -2 },
                { at: 0.45, roll: -1.8 },
            ],
        ],
        pole: [
            { at: -0.35, hand: [0.22, 0.52, 0.1], yaw: 1.05, pitch: -0.62 },
            { at: 0, hand: [0.14, 0.36, 0.2], yaw: 0.15, pitch: -0.02 },
            { at: 0.18, hand: [0.34, 0.5, 0.3], yaw: -0.4, pitch: 0.95 },
            { at: 0.45, hand: [0.32, 0.5, 0.31], yaw: -0.45, pitch: 1 },
        ],
        fist: [
            { at: -0.35, hand: [0.22, 0.08, -0.24], other: [0, 0.34, -0.36] },
            { at: 0, hand: [0.5, 0.42, 0.1], other: [0.14, 0.32, -0.32] },
            { at: 0.18, hand: [0.24, 0.92, 0.34], other: [0.22, 0.28, -0.32] },
            { at: 0.45, hand: [0.16, 0.86, 0.34], other: [0.22, 0.28, -0.3] },
        ],
        deck: [
            {
                at: -0.35,
                hand: [0.26, 0.22, -0.3],
                other: [-0.08, 0.3, -0.38],
                yaw: 1.6,
                pitch: -0.6,
            },
            { at: 0, hand: [0.52, 0.42, 0.1], other: [0.06, 0.26, -0.38], yaw: 0.15, pitch: 0.1 },
            {
                at: 0.18,
                hand: [0.24, 0.92, 0.36],
                other: [0.2, 0.24, -0.34],
                yaw: -1.15,
                pitch: 0.8,
            },
            {
                at: 0.45,
                hand: [0.14, 0.9, 0.38],
                other: [0.2, 0.24, -0.32],
                yaw: -1.5,
                pitch: 0.95,
            },
            ...[
                { at: -0.35, roll: -2 },
                { at: 0.18, roll: -2 },
                { at: 0.45, roll: -1.8 },
            ],
        ],
        needle: [
            {
                at: -0.35,
                hand: [0.26, 0.22, -0.3],
                other: [-0.08, 0.3, -0.38],
                yaw: 1.6,
                pitch: -0.6,
            },
            { at: 0, hand: [0.52, 0.42, 0.1], other: [0.06, 0.26, -0.38], yaw: 0.15, pitch: 0.1 },
            {
                at: 0.18,
                hand: [0.24, 0.92, 0.36],
                other: [0.2, 0.24, -0.34],
                yaw: -1.15,
                pitch: 0.8,
            },
            {
                at: 0.45,
                hand: [0.14, 0.9, 0.38],
                other: [0.2, 0.24, -0.32],
                yaw: -1.5,
                pitch: 0.95,
            },
        ],
    },
};
