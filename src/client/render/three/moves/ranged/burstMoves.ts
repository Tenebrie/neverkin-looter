import type { RangedGrip, WeaponMove } from '../moveTypes.ts';

/**
 * Three quick ones, each kicking a little higher than the one before. The shots are at 0, 0.2 and 0.4,
 * which is what skills time theirs by.
 *
 * After a hit the weapon goes ahead of the hand, and the body stays behind it, see `moveAhead`. So what
 * the weapon does for the later shots is at 0.26 and 0.49 here, and what the chest does at 0.17 and 0.35.
 */
export const burst: WeaponMove<RangedGrip> = {
    throws: { what: 'needle', at: [0, 0.2, 0.4] },
    body: [
        { at: -0.35, turn: 0.05, sink: 0.04, shift: -0.03, step: 0.12 },
        { at: 0, turn: 0.2, lean: 0.08, sink: 0.08, shift: 0.08, step: 0.36 },
        { at: 0.5, sink: 0.09, shift: 0.02, step: 0.4 },
        { at: 0.75, turn: 0.18, lean: 0.05, sink: 0.06, shift: 0.05, step: 0.38 },
    ],
    hands: {
        // Each kick is caught before the next one, but never quite.
        handgun: [
            { at: -0.25, hand: [0.48, 0.48, 0.12], other: [0.14, 0.28, -0.32], yaw: 0, pitch: 0 },
            { at: 0, hand: [0.53, 0.49, 0.1], other: [-0.04, 0.24, -0.4], yaw: 0, pitch: 0 },
            { at: 0.06, hand: [0.42, 0.55, 0.13] },
            { at: 0.2, hand: [0.51, 0.52, 0.1] },
            { at: 0.26, hand: [0.37, 0.61, 0.14] },
            { at: 0.4, hand: [0.49, 0.55, 0.1] },
            { at: 0.47, hand: [0.3, 0.68, 0.16] },
            { at: 0.75, hand: [0.48, 0.48, 0.12], other: [0, 0.22, -0.38] },
            ...[
                { at: 0.08, pitch: 0.4 },
                { at: 0.26, pitch: 0.05 },
                { at: 0.33, pitch: 0.65 },
                { at: 0.49, pitch: 0.1 },
                { at: 0.57, pitch: 0.95 },
                { at: 0.85, yaw: 0, pitch: -0.04 },
            ],
            ...[
                { at: -0.35, turn: 0.05 },
                { at: 0, turn: 0.22, lean: 0.08 },
                { at: 0.06, turn: 0.13, lean: 0.03 },
                { at: 0.17, turn: 0.21, lean: 0.06 },
                { at: 0.23, turn: 0.08, lean: -0.02 },
                { at: 0.35, turn: 0.19, lean: 0.03 },
                { at: 0.42, turn: 0, lean: -0.1 },
                { at: 0.75, turn: 0.18, lean: 0.05 },
            ],
            ...[
                { at: -0.35, shift: -0.03 },
                { at: 0, shift: 0.08 },
                { at: 0.06, shift: 0.04 },
                { at: 0.14, shift: 0.07 },
                { at: 0.2, shift: 0.01 },
                { at: 0.3, shift: 0.05 },
                { at: 0.38, shift: -0.05 },
                { at: 0.75, shift: 0.05 },
            ],
        ],
        // Three flicks of its head, out of the wrist.
        staff: [
            { at: -0.35, hand: [0.18, 0.38, 0.36], other: [0.22, 0.32, -0.26] },
            { at: 0, hand: [0.45, 0.42, 0.3], other: [0.02, 0.24, -0.4] },
            { at: 0.1, hand: [0.33, 0.46, 0.32] },
            { at: 0.2, hand: [0.46, 0.43, 0.3] },
            { at: 0.3, hand: [0.31, 0.5, 0.33] },
            { at: 0.4, hand: [0.46, 0.44, 0.32], other: [-0.1, 0.24, -0.4] },
            { at: 0.75, hand: [0.41, 0.36, 0.32], other: [-0.02, 0.2, -0.36] },
            ...[
                { at: -0.35, yaw: -0.15, pitch: 1.55 },
                { at: 0, yaw: 0, pitch: 0.55 },
                { at: 0.13, pitch: 1.05 },
                { at: 0.26, pitch: 0.55 },
                { at: 0.38, pitch: 1.25 },
                { at: 0.49, pitch: 0.5 },
                { at: 0.58, pitch: 0.38 },
                { at: 0.85, yaw: 0, pitch: 0.7 },
            ],
            ...[
                { at: -0.35, turn: -0.2, lean: -0.03 },
                { at: 0, turn: 0.2, lean: 0.09 },
                { at: 0.09, turn: 0.1, lean: 0.04 },
                { at: 0.17, turn: 0.24, lean: 0.1 },
                { at: 0.26, turn: 0.1, lean: 0.03 },
                { at: 0.38, turn: 0.26, lean: 0.14 },
                { at: 0.75, turn: 0.22, lean: 0.06 },
            ],
        ],
        // Dealt from the top of the pack in the other hand, one after the other.
        deck: [
            { at: -0.3, hand: [0.32, 0.42, 0.1], other: [0.34, 0.36, -0.09] },
            { at: 0, hand: [0.53, 0.47, 0.08], other: [0.26, 0.34, -0.2] },
            { at: 0.1, hand: [0.35, 0.44, 0.12], other: [0.34, 0.37, -0.08] },
            { at: 0.2, hand: [0.52, 0.49, 0.14], other: [0.24, 0.34, -0.21] },
            { at: 0.3, hand: [0.34, 0.46, 0.14], other: [0.34, 0.38, -0.07] },
            { at: 0.4, hand: [0.52, 0.52, 0.2], other: [0.2, 0.32, -0.24] },
            { at: 0.52, hand: [0.48, 0.5, 0.32], other: [0.14, 0.3, -0.28] },
            { at: 0.75, hand: [0.42, 0.4, 0.28], other: [0.16, 0.28, -0.28] },
            ...[
                { at: -0.3, yaw: 0.8, pitch: 0.2, roll: 1.57 },
                { at: 0, yaw: 0.1, pitch: 0.05 },
                { at: 0.13, yaw: 0.9, pitch: 0.2 },
                { at: 0.26, yaw: 0.05, pitch: 0.08 },
                { at: 0.38, yaw: 0.9, pitch: 0.2 },
                { at: 0.49, yaw: 0, pitch: 0.1 },
                { at: 0.62, yaw: -0.5, pitch: 0.1, roll: 1.57 },
                { at: 0.85, yaw: -0.2, pitch: 0.3, roll: 1.4 },
            ],
            ...[
                { at: -0.3, turn: 0.18 },
                { at: 0, turn: 0.05, lean: 0.07 },
                { at: 0.09, turn: 0.18, lean: 0.05 },
                { at: 0.17, turn: 0, lean: 0.08 },
                { at: 0.26, turn: 0.14, lean: 0.05 },
                { at: 0.4, turn: -0.18, lean: 0.09 },
                { at: 0.75, turn: -0.12, lean: 0.04 },
            ],
        ],
        // From beside the ear, with a short flick for each. The other hand has the next ones ready.
        needle: [
            { at: -0.35, hand: [0.08, 0.64, 0.3], other: [0.34, 0.4, -0.16] },
            { at: 0, hand: [0.5, 0.55, 0.12], other: [0.2, 0.36, -0.26] },
            { at: 0.1, hand: [0.26, 0.6, 0.22], other: [0.3, 0.4, -0.2] },
            { at: 0.2, hand: [0.51, 0.54, 0.11], other: [0.14, 0.34, -0.3] },
            { at: 0.3, hand: [0.22, 0.64, 0.24], other: [0.26, 0.38, -0.24] },
            { at: 0.4, hand: [0.52, 0.53, 0.09], other: [0.04, 0.3, -0.36] },
            { at: 0.52, hand: [0.53, 0.36, 0.04], other: [-0.04, 0.26, -0.38] },
            { at: 0.75, hand: [0.42, 0.28, 0.1], other: [0.02, 0.22, -0.36] },
            ...[
                { at: -0.35, yaw: 0, pitch: 0.2 },
                { at: 0, pitch: 0 },
                { at: 0.13, pitch: 0.2 },
                { at: 0.26, pitch: 0 },
                { at: 0.38, pitch: 0.2 },
                { at: 0.49, pitch: 0 },
                { at: 0.75, yaw: 0, pitch: -0.4 },
            ],
            ...[
                { at: -0.35, turn: -0.35, lean: -0.03 },
                { at: 0, turn: 0.18, lean: 0.08 },
                { at: 0.09, turn: -0.04, lean: 0.03 },
                { at: 0.17, turn: 0.2, lean: 0.09 },
                { at: 0.26, turn: -0.08, lean: 0.02 },
                { at: 0.4, turn: 0.36, lean: 0.15 },
                { at: 0.75, turn: 0.24, lean: 0.07 },
            ],
        ],
    },
};
