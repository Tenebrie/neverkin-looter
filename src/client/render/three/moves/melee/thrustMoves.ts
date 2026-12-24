import type { MeleeGrip, WeaponMove } from '../moveTypes.ts';

/** Straight ahead, with a step into it. A long weapon slides along past the waist, rather than through it. */
export const thrust: WeaponMove<MeleeGrip> = {
    body: [
        { at: -0.35, turn: -0.42, lean: -0.04, sink: 0.04, shift: -0.09, step: 0.1 },
        { at: 0, turn: 0.35, lean: 0.14, sink: 0.06, shift: 0.17, step: 0.5 },
        { at: 0.12, turn: 0.45, lean: 0.18, sink: 0.08, shift: 0.21, step: 0.54 },
        { at: 0.35, turn: 0.38, lean: 0.14, sink: 0.07, shift: 0.17, step: 0.52 },
    ],
    hands: {
        blade: [
            { at: -0.35, hand: [-0.12, 0.3, 0.32], other: [0.3, 0.34, -0.2], yaw: 0, pitch: 0.05 },
            { at: 0, hand: [0.47, 0.42, 0.19], other: [-0.04, 0.26, -0.46], yaw: 0, pitch: 0.02 },
            { at: 0.12, hand: [0.49, 0.44, 0.26], other: [0, 0.26, -0.47], yaw: 0, pitch: 0 },
            {
                at: 0.35,
                hand: [0.49, 0.42, 0.22],
                other: [-0.03, 0.26, -0.46],
                yaw: 0,
                pitch: 0.05,
            },
            ...[
                { at: -0.35, roll: 1.2 },
                { at: 0.12, roll: 1.2 },
                { at: 0.35, roll: 1 },
            ],
        ],
        pole: [
            { at: -0.5, hand: [-0.22, 0.28, 0.27], yaw: 0, pitch: 0.04, turn: -0.22 },
            { at: 0, hand: [0.35, 0.32, 0.24], yaw: 0, pitch: 0.04, turn: 0 },
            { at: 0.1, hand: [0.45, 0.33, 0.28], yaw: 0, pitch: 0.02, turn: 0.08 },
            { at: 0.35, hand: [0.43, 0.33, 0.27], yaw: 0, pitch: 0.02, turn: 0.06 },
        ],
        fist: [
            { at: -0.35, hand: [0.08, 0.36, 0.26], other: [0.34, 0.44, -0.12] },
            { at: 0, hand: [0.5, 0.46, 0.2], other: [0.12, 0.38, -0.24] },
            { at: 0.12, hand: [0.49, 0.47, 0.26], other: [0.06, 0.34, -0.26] },
            { at: 0.4, hand: [0.39, 0.4, 0.17], other: [0.12, 0.36, -0.24] },
        ],
        // Flat, with the open edge of the fan ahead.
        deck: [
            {
                at: -0.35,
                hand: [0.02, 0.34, 0.3],
                other: [0.32, 0.36, -0.16],
                yaw: 0.3,
                pitch: 0.2,
            },
            { at: 0, hand: [0.5, 0.44, 0.2], other: [-0.04, 0.26, -0.46], yaw: 0, pitch: 0.05 },
            { at: 0.12, hand: [0.49, 0.45, 0.26], other: [0, 0.26, -0.47], yaw: 0, pitch: 0 },
            { at: 0.35, hand: [0.49, 0.44, 0.22], other: [-0.03, 0.26, -0.46], yaw: 0, pitch: 0.1 },
            ...[
                { at: -0.35, roll: 1.57 },
                { at: 0.35, roll: 1.4 },
            ],
        ],
        needle: [
            { at: -0.35, hand: [-0.06, 0.4, 0.3], other: [0.36, 0.42, -0.16], yaw: 0, pitch: 0 },
            { at: 0, hand: [0.5, 0.46, 0.2], other: [-0.04, 0.26, -0.46], yaw: 0, pitch: 0 },
            { at: 0.12, hand: [0.49, 0.47, 0.26], other: [0, 0.26, -0.47], yaw: 0, pitch: 0 },
            { at: 0.35, hand: [0.49, 0.45, 0.22], other: [-0.03, 0.26, -0.46], yaw: 0, pitch: 0 },
        ],
    },
};

/** A quick one to the chest, with hardly any wind-up. High and low take turns. */
export const jab: WeaponMove<MeleeGrip> = {
    then: 'lowJab',
    body: [
        { at: -0.6, turn: -0.08, shift: -0.02 },
        { at: 0, turn: 0.18, lean: 0.06, sink: 0.03, shift: 0.07, step: 0.2 },
        { at: 0.1, turn: 0.24, lean: 0.08, sink: 0.04, shift: 0.1, step: 0.24 },
        { at: 0.35, turn: 0.22, lean: 0.07, sink: 0.04, shift: 0.09, step: 0.24 },
    ],
    hands: {
        blade: [
            { at: -0.4, hand: [0.1, 0.32, 0.28], yaw: 0, pitch: 0.12, roll: 1.2 },
            { at: 0, hand: [0.5, 0.47, 0.12], yaw: 0, pitch: 0.02 },
            { at: 0.1, hand: [0.57, 0.48, 0.1], yaw: 0, pitch: 0, roll: 1.2 },
            { at: 0.35, hand: [0.5, 0.44, 0.12], yaw: 0, pitch: 0.05, roll: 1 },
        ],
        // Briar's own way with a spear: straight from where it rests, with her shoulder behind it.
        pole: [
            { at: 0, hand: [0.29, 0.38, 0.25], yaw: 0, pitch: 0.05 },
            { at: 0.1, hand: [0.36, 0.41, 0.29], yaw: 0, pitch: 0.05 },
            { at: 0.35, hand: [0.35, 0.4, 0.28], yaw: 0, pitch: 0.05 },
            ...[
                { at: -0.5, turn: -0.2, lean: -0.03, shift: -0.05 },
                { at: 0, turn: 0.05, lean: 0.14, sink: 0.05, shift: 0.14, step: 0.32 },
                { at: 0.1, turn: 0.12, lean: 0.2, sink: 0.08, shift: 0.2, step: 0.38 },
                { at: 0.35, turn: 0.1, lean: 0.16, sink: 0.06, shift: 0.16, step: 0.36 },
            ],
        ],
        fist: [
            { at: -0.4, hand: [0.16, 0.42, 0.22], other: [0.26, 0.42, -0.14] },
            { at: 0, hand: [0.54, 0.5, 0.08], other: [0.18, 0.42, -0.18] },
            { at: 0.1, hand: [0.58, 0.5, 0.06], other: [0.16, 0.42, -0.18] },
            { at: 0.35, hand: [0.34, 0.44, 0.14], other: [0.2, 0.42, -0.16] },
        ],
        deck: [
            { at: -0.4, hand: [0.18, 0.36, 0.24], yaw: 0.2, pitch: 0.4, roll: 1.4 },
            { at: 0, hand: [0.53, 0.48, 0.1], yaw: 0, pitch: 0.08 },
            { at: 0.1, hand: [0.58, 0.48, 0.08], yaw: 0, pitch: 0, roll: 1.57 },
            { at: 0.35, hand: [0.46, 0.42, 0.12], yaw: 0.1, pitch: 0.2, roll: 1.4 },
        ],
        needle: [
            { at: -0.4, hand: [0.14, 0.42, 0.26], yaw: 0, pitch: 0 },
            { at: 0, hand: [0.53, 0.5, 0.1], yaw: 0, pitch: 0 },
            { at: 0.1, hand: [0.59, 0.5, 0.08], yaw: 0, pitch: -0.02 },
            { at: 0.35, hand: [0.48, 0.44, 0.12], yaw: 0, pitch: 0 },
        ],
    },
};

/** The same below the guard. */
export const lowJab: WeaponMove<MeleeGrip> = {
    then: 'jab',
    body: [
        { at: -0.6, turn: -0.06, sink: 0.02 },
        { at: 0, turn: 0.18, lean: 0.12, sink: 0.08, shift: 0.09, step: 0.28 },
        { at: 0.1, turn: 0.24, lean: 0.15, sink: 0.1, shift: 0.12, step: 0.32 },
        { at: 0.35, turn: 0.22, lean: 0.13, sink: 0.09, shift: 0.1, step: 0.32 },
    ],
    hands: {
        blade: [
            { at: -0.4, hand: [0.08, 0.2, 0.3], yaw: 0, pitch: 0.05, roll: 1.2 },
            { at: 0, hand: [0.48, 0.3, 0.14], yaw: 0, pitch: -0.08 },
            { at: 0.1, hand: [0.54, 0.29, 0.12], yaw: 0, pitch: -0.1, roll: 1.2 },
            { at: 0.35, hand: [0.48, 0.28, 0.14], yaw: 0, pitch: -0.04, roll: 1 },
        ],
        pole: [
            { at: 0, hand: [0.27, 0.23, 0.25], yaw: 0, pitch: 0.06 },
            { at: 0.1, hand: [0.34, 0.21, 0.28], yaw: 0, pitch: 0.05 },
            { at: 0.35, hand: [0.33, 0.21, 0.27], yaw: 0, pitch: 0.05 },
            ...[
                { at: -0.5, turn: -0.18, lean: 0, shift: -0.04 },
                { at: 0, turn: 0.05, lean: 0.2, sink: 0.1, shift: 0.14, step: 0.34 },
                { at: 0.1, turn: 0.12, lean: 0.26, sink: 0.13, shift: 0.19, step: 0.4 },
                { at: 0.35, turn: 0.1, lean: 0.22, sink: 0.11, shift: 0.16, step: 0.38 },
            ],
        ],
        fist: [
            { at: -0.4, hand: [0.1, 0.24, 0.26], other: [0.26, 0.42, -0.14] },
            { at: 0, hand: [0.5, 0.3, 0.1], other: [0.2, 0.44, -0.16] },
            { at: 0.1, hand: [0.54, 0.3, 0.08], other: [0.18, 0.44, -0.16] },
            { at: 0.35, hand: [0.32, 0.32, 0.16], other: [0.2, 0.42, -0.16] },
        ],
        deck: [
            { at: -0.4, hand: [0.12, 0.24, 0.28], yaw: 0.2, pitch: 0.2, roll: 1.4 },
            { at: 0, hand: [0.5, 0.3, 0.12], yaw: 0, pitch: -0.05 },
            { at: 0.1, hand: [0.55, 0.3, 0.1], yaw: 0, pitch: -0.1, roll: 1.57 },
            { at: 0.35, hand: [0.44, 0.28, 0.14], yaw: 0.1, pitch: 0.1, roll: 1.4 },
        ],
        needle: [
            { at: -0.4, hand: [0.1, 0.22, 0.3], yaw: 0, pitch: 0 },
            { at: 0, hand: [0.5, 0.3, 0.12], yaw: 0, pitch: -0.05 },
            { at: 0.1, hand: [0.56, 0.3, 0.1], yaw: 0, pitch: -0.08 },
            { at: 0.35, hand: [0.46, 0.28, 0.14], yaw: 0, pitch: -0.05 },
        ],
    },
};

/** A fencer's: far ahead on a bent knee, with the other arm thrown back. */
export const lunge: WeaponMove<MeleeGrip> = {
    body: [
        { at: -0.4, turn: -0.48, lean: -0.08, sink: 0.07, shift: -0.14, step: 0.08 },
        { at: 0, turn: 0.36, lean: 0.2, sink: 0.1, shift: 0.26, step: 0.66, flare: 0.15 },
        { at: 0.1, turn: 0.46, lean: 0.26, sink: 0.14, shift: 0.31, step: 0.72, flare: 0.35 },
        { at: 0.4, turn: 0.42, lean: 0.23, sink: 0.13, shift: 0.27, step: 0.7, flare: 0.3 },
    ],
    hands: {
        blade: [
            { at: -0.4, hand: [-0.16, 0.34, 0.3], other: [0.32, 0.36, -0.2], yaw: 0, pitch: 0.05 },
            { at: 0, hand: [0.48, 0.46, 0.2], other: [-0.13, 0.36, -0.52], yaw: 0, pitch: 0.02 },
            { at: 0.1, hand: [0.49, 0.48, 0.26], other: [-0.07, 0.36, -0.53], yaw: 0, pitch: 0 },
            { at: 0.4, hand: [0.49, 0.47, 0.24], other: [-0.09, 0.36, -0.52], yaw: 0, pitch: 0.02 },
            ...[
                { at: -0.4, roll: 1.2 },
                { at: 0.4, roll: 1.2 },
            ],
        ],
        // Drawn all the way back along her flank, and then low and as far as both arms go.
        pole: [
            { at: -0.4, hand: [-0.36, 0.3, 0.26], yaw: 0, pitch: 0.02 },
            { at: 0, hand: [0.36, 0.27, 0.26], yaw: 0, pitch: 0.04 },
            { at: 0.1, hand: [0.45, 0.25, 0.3], yaw: 0, pitch: 0.05 },
            { at: 0.4, hand: [0.45, 0.25, 0.29], yaw: 0, pitch: 0.05 },
            ...[
                { at: -0.4, turn: -0.3, lean: -0.14, sink: 0.05, shift: -0.2 },
                { at: 0, turn: 0.06, lean: 0.3, sink: 0.16, shift: 0.3 },
                { at: 0.1, turn: 0.12, lean: 0.4, sink: 0.22, shift: 0.36 },
                { at: 0.4, turn: 0.1, lean: 0.36, sink: 0.2, shift: 0.32 },
            ],
        ],
        fist: [
            { at: -0.4, hand: [0, 0.34, 0.3], other: [0.34, 0.44, -0.14] },
            { at: 0, hand: [0.5, 0.48, 0.21], other: [-0.14, 0.3, -0.38] },
            { at: 0.1, hand: [0.48, 0.49, 0.26], other: [-0.24, 0.3, -0.38] },
            { at: 0.4, hand: [0.45, 0.45, 0.22], other: [-0.18, 0.3, -0.36] },
        ],
        deck: [
            {
                at: -0.4,
                hand: [-0.04, 0.4, 0.32],
                other: [0.34, 0.38, -0.16],
                yaw: 0.2,
                pitch: 0.3,
            },
            { at: 0, hand: [0.5, 0.47, 0.21], other: [-0.13, 0.36, -0.52], yaw: 0, pitch: 0.05 },
            { at: 0.1, hand: [0.49, 0.48, 0.26], other: [-0.07, 0.36, -0.53], yaw: 0, pitch: 0 },
            { at: 0.4, hand: [0.5, 0.47, 0.24], other: [-0.09, 0.36, -0.52], yaw: 0, pitch: 0.08 },
            ...[
                { at: -0.4, roll: 1.57 },
                { at: 0.4, roll: 1.5 },
            ],
        ],
        needle: [
            { at: -0.4, hand: [-0.12, 0.46, 0.3], other: [0.36, 0.42, -0.18], yaw: 0, pitch: 0 },
            { at: 0, hand: [0.5, 0.48, 0.21], other: [-0.13, 0.36, -0.52], yaw: 0, pitch: 0 },
            { at: 0.1, hand: [0.49, 0.49, 0.26], other: [-0.07, 0.36, -0.53], yaw: 0, pitch: 0 },
            { at: 0.4, hand: [0.49, 0.48, 0.24], other: [-0.09, 0.36, -0.52], yaw: 0, pitch: 0 },
        ],
    },
};
