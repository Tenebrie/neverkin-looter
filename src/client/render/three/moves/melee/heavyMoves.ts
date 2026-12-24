import type { MeleeGrip, WeaponMove } from '../moveTypes.ts';

/** Down from over the head. */
export const overhead: WeaponMove<MeleeGrip> = {
    body: [
        { at: -0.3, turn: -0.28, lean: -0.13, shift: -0.07, step: 0.1 },
        { at: 0, turn: 0.2, lean: 0.2, sink: 0.06, shift: 0.11, step: 0.4 },
        { at: 0.14, turn: 0.32, lean: 0.34, sink: 0.15, shift: 0.15, step: 0.46, flare: 0.15 },
        { at: 0.45, turn: 0.27, lean: 0.27, sink: 0.12, shift: 0.13, step: 0.44 },
    ],
    hands: {
        blade: [
            { at: -0.3, hand: [-0.08, 0.94, 0.2], other: [0.34, 0.5, -0.18], yaw: 0, pitch: 2.2 },
            { at: 0, hand: [0.46, 0.56, 0.1], other: [0.08, 0.26, -0.36], yaw: 0, pitch: 0.35 },
            { at: 0.14, hand: [0.4, 0.14, 0.08], other: [-0.14, 0.2, -0.4], yaw: 0, pitch: -0.75 },
            { at: 0.45, hand: [0.37, 0.12, 0.1], other: [-0.12, 0.18, -0.38], yaw: 0, pitch: -0.7 },
        ],
        pole: [
            { at: -0.3, hand: [-0.2, 0.62, 0.22], yaw: 0, pitch: 1.35 },
            { at: 0, hand: [0.1, 0.5, 0.16], yaw: 0, pitch: 0.25 },
            { at: 0.14, hand: [0.12, 0.44, 0.14], yaw: 0, pitch: -0.45 },
            { at: 0.45, hand: [0.1, 0.42, 0.15], yaw: 0, pitch: -0.4 },
        ],
        fist: [
            { at: -0.3, hand: [0, 0.96, 0.18], other: [0.36, 0.5, -0.14] },
            { at: 0, hand: [0.48, 0.52, 0.1], other: [0.1, 0.3, -0.32] },
            { at: 0.14, hand: [0.42, 0.14, 0.1], other: [-0.1, 0.24, -0.36] },
            { at: 0.45, hand: [0.36, 0.14, 0.14], other: [-0.04, 0.24, -0.34] },
        ],
        // The whole hand of cards, slapped down on them.
        deck: [
            { at: -0.3, hand: [0, 0.96, 0.18], other: [0.36, 0.46, -0.16], yaw: 0, pitch: 1.9 },
            { at: 0, hand: [0.5, 0.56, 0.1], other: [0.08, 0.26, -0.36], yaw: 0, pitch: 0.4 },
            { at: 0.14, hand: [0.44, 0.14, 0.08], other: [-0.14, 0.24, -0.4], yaw: 0, pitch: -0.7 },
            { at: 0.45, hand: [0.4, 0.14, 0.1], other: [-0.12, 0.22, -0.38], yaw: 0, pitch: -0.6 },
        ],
        // Turned over in the hand, and down like an awl.
        needle: [
            { at: -0.3, hand: [0.04, 0.96, 0.18], other: [0.36, 0.48, -0.16], yaw: 0, pitch: 0.1 },
            { at: 0, hand: [0.48, 0.58, 0.1], other: [0.08, 0.28, -0.36], yaw: 0, pitch: -0.75 },
            { at: 0.14, hand: [0.44, 0.2, 0.08], other: [-0.14, 0.26, -0.4], yaw: 0, pitch: -1.25 },
            { at: 0.45, hand: [0.4, 0.2, 0.1], other: [-0.12, 0.24, -0.38], yaw: 0, pitch: -1.2 },
        ],
    },
};

/** Everything they have: all the way around from behind, in both hands where the weapon has room for them. */
export const powerStrike: WeaponMove<MeleeGrip> = {
    body: [
        { at: -0.3, turn: -0.75, lean: -0.06, sink: 0.08, shift: -0.12, step: -0.1 },
        { at: 0, turn: 0.25, lean: 0.2, sink: 0.12, shift: 0.16, step: 0.56, flare: 0.1 },
        { at: 0.18, turn: 1, lean: 0.22, sink: 0.15, shift: 0.2, step: 0.62, flare: 0.35 },
        { at: 0.5, turn: 0.88, lean: 0.12, sink: 0.11, shift: 0.15, step: 0.58 },
    ],
    hands: {
        // Beside the shoulder in both hands, as a batter holds it.
        blade: [
            { at: -0.3, hand: [0.1, 0.6, 0.36], yaw: -1.9, pitch: 0.8, both: 1 },
            { at: 0, hand: [0.46, 0.42, 0.1], yaw: -0.2, pitch: 0.05, both: 1 },
            { at: 0.18, hand: [0.36, 0.42, -0.28], yaw: 1.9, pitch: 0.25, both: 1 },
            { at: 0.5, hand: [0.34, 0.42, -0.28], yaw: 2.1, pitch: 0.35, both: 0.7 },
            ...[
                { at: -0.3, roll: 1.57 },
                { at: 0.5, roll: 1.5 },
            ],
        ],
        // Down through whatever stands there, from over the shoulder. Four legs rear up, and come down
        // with it.
        pole: [
            { at: -0.35, hand: [-0.3, 0.74, 0.3], yaw: 0, pitch: -0.12, turn: -0.5, lean: -0.16 },
            { at: 0, hand: [0.34, 0.5, 0.16], yaw: 0, pitch: -0.3, turn: 0.42, lean: 0.24 },
            { at: 0.1, hand: [0.46, 0.38, 0.12], yaw: 0, pitch: -0.36, turn: 0.54, lean: 0.36 },
            { at: 0.4, hand: [0.43, 0.38, 0.12], yaw: 0, pitch: -0.36, turn: 0.48, lean: 0.32 },
            ...[
                { at: -0.35, rear: 0.5 },
                { at: -0.15, rear: 0.42 },
                { at: 0.04, rear: 0 },
                { at: -0.35, sink: 0.04 },
                { at: 0, sink: 0.12 },
                { at: 0.14, sink: 0.24 },
                { at: 0.4, sink: 0.18 },
            ],
        ],
        // Up from below, with the whole body.
        fist: [
            {
                at: -0.35,
                hand: [-0.12, 0.04, 0.38],
                other: [0.32, 0.42, -0.14],
                turn: -0.8,
                lean: 0.14,
            },
            { at: 0, hand: [0.46, 0.5, 0.08], other: [0.04, 0.3, -0.34], turn: 0.42, sink: 0.05 },
            {
                at: 0.14,
                hand: [0.38, 0.8, 0.04],
                other: [-0.1, 0.26, -0.38],
                turn: 0.72,
                lean: -0.08,
            },
            {
                at: 0.45,
                hand: [0.32, 0.66, 0.1],
                other: [-0.04, 0.26, -0.36],
                turn: 0.5,
                sink: 0.02,
            },
        ],
        // Both hands full of cards, crossed and torn apart.
        deck: [
            { at: -0.3, hand: [0.22, 0.52, -0.26], other: [0.26, 0.4, 0.22], yaw: 1.8, pitch: 0.4 },
            { at: 0, hand: [0.52, 0.46, 0.1], other: [0.5, 0.42, -0.12], yaw: 0.25, pitch: 0.1 },
            {
                at: 0.18,
                hand: [0.2, 0.52, 0.52],
                other: [0.16, 0.46, -0.52],
                yaw: -1.3,
                pitch: 0.15,
            },
            { at: 0.5, hand: [0.1, 0.48, 0.52], other: [0.06, 0.42, -0.5], yaw: -1.5, pitch: 0.3 },
            ...[
                { at: -0.3, roll: -1.57, turn: 0.35, step: 0.1 },
                { at: 0, turn: 0.1 },
                { at: 0.18, turn: -0.1 },
                { at: 0.5, roll: -1.3, turn: -0.08 },
            ],
        ],
        // Pushed in with both hands, as through sailcloth. The left one aims, and takes hold on the way.
        needle: [
            {
                at: -0.3,
                hand: [0.04, 0.44, 0.34],
                other: [0.44, 0.44, -0.06],
                yaw: 0,
                pitch: 0.05,
                both: 0,
                turn: -0.5,
            },
            { at: 0, hand: [0.46, 0.42, 0.06], yaw: 0, pitch: 0, both: 1, turn: 0.2 },
            { at: 0.12, hand: [0.54, 0.42, 0.03], yaw: 0, pitch: -0.05, both: 1, turn: 0.28 },
            { at: 0.5, hand: [0.5, 0.4, 0.05], yaw: 0, pitch: 0, both: 0.8, turn: 0.22 },
        ],
    },
};
