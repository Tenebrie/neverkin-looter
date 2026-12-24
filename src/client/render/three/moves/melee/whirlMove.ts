import type { MeleeGrip, WeaponMove } from '../moveTypes.ts';

/**
 * Once around with the weapon level and far out, on one foot. Both arms swing against it first, straight
 * from where they rest, and take the body along as they come back. It turns the way a slash goes, and
 * ends with the weapon on the right, where the next slash begins.
 */
export const whirl: WeaponMove<MeleeGrip> = {
    body: [
        { at: -0.6, turn: -0.6, lean: 0.02, sink: 0.13, shift: -0.05, step: 0.1 },
        { at: 0, turn: -0.12, lean: 0.1, sink: 0.08, shift: 0.02, step: 0.24 },
        { at: 0.3, turn: -0.05, lean: 0.08, sink: 0.06, shift: 0.02, step: 0.2 },
        { at: 0.6, turn: -0.35, lean: 0.03, sink: 0.08, shift: 0, step: 0.1 },
        ...[
            { at: -0.6, spin: -0.07, legs: 1, raise: 0, knee: 0, rear: 0, flare: 0.1 },
            { at: 0, spin: 0.34, raise: -0.3, knee: 0.7, rear: 0.2, flare: 0.6 },
            { at: 0.2, spin: 0.7, raise: -0.4, knee: 0.95, rear: 0.2, flare: 1 },
            { at: 0.55, spin: 1, raise: 0, knee: 0, legs: 1, rear: 0, flare: 0.6 },
        ],
    ],
    hands: {
        blade: [
            { at: -0.6, hand: [0, 0.3, 0.5], other: [0.42, 0.34, 0.08], yaw: -1.3, pitch: 0 },
            { at: 0, hand: [0.24, 0.44, 0.54], other: [0.1, 0.42, -0.54], yaw: -1.05, pitch: 0 },
            { at: 0.3, hand: [0.18, 0.44, 0.58], other: [0, 0.44, -0.56], yaw: -1.3, pitch: 0 },
            { at: 0.6, hand: [0.06, 0.48, 0.5], other: [0.16, 0.34, -0.42], yaw: -1.5, pitch: 0.2 },
            ...[
                { at: -0.6, roll: 1.57 },
                { at: 0.6, roll: 1.57 },
            ],
        ],
        // Let go with the left one, as a spear in one hand reaches further.
        pole: [
            { at: -0.6, hand: [0, 0.34, 0.44], other: [0.42, 0.34, 0.02], yaw: -1, pitch: 0 },
            { at: 0, hand: [0.16, 0.42, 0.5], other: [0.1, 0.42, -0.54], yaw: -0.95, pitch: 0 },
            { at: 0.3, hand: [0.12, 0.42, 0.52], other: [0, 0.44, -0.56], yaw: -1.1, pitch: 0 },
            { at: 0.6, hand: [0.02, 0.4, 0.44], other: [0.16, 0.34, -0.42], yaw: -1, pitch: 0.06 },
            ...[
                { at: -0.6, both: 0 },
                { at: 0.6, both: 0 },
            ],
        ],
        // Both arms out, and whoever stands there gets the back of one hand or the edge of the other.
        fist: [
            { at: -0.6, hand: [0, 0.32, 0.48], other: [0.42, 0.36, 0.1] },
            { at: 0, hand: [0.22, 0.46, 0.58], other: [0.16, 0.44, -0.56] },
            { at: 0.3, hand: [0.14, 0.46, 0.6], other: [0.08, 0.44, -0.58] },
            { at: 0.6, hand: [0.1, 0.4, 0.44], other: [0.2, 0.38, -0.36] },
        ],
        deck: [
            {
                at: -0.6,
                hand: [0.02, 0.32, 0.48],
                other: [0.42, 0.34, 0.08],
                yaw: -1.2,
                pitch: 0.05,
            },
            { at: 0, hand: [0.24, 0.46, 0.56], other: [0.1, 0.42, -0.54], yaw: -1, pitch: 0 },
            { at: 0.3, hand: [0.18, 0.46, 0.58], other: [0, 0.44, -0.56], yaw: -1.2, pitch: 0 },
            { at: 0.6, hand: [0.08, 0.46, 0.5], other: [0.16, 0.34, -0.42], yaw: -1.2, pitch: 0.2 },
            ...[
                { at: -0.6, roll: 1.57 },
                { at: 0.6, roll: 1.5 },
            ],
        ],
        needle: [
            { at: -0.6, hand: [0.02, 0.32, 0.48], other: [0.42, 0.34, 0.08], yaw: -1.2, pitch: 0 },
            { at: 0, hand: [0.24, 0.46, 0.56], other: [0.1, 0.46, -0.54], yaw: -1, pitch: 0 },
            { at: 0.3, hand: [0.18, 0.46, 0.58], other: [0, 0.5, -0.56], yaw: -1.2, pitch: 0 },
            { at: 0.6, hand: [0.08, 0.46, 0.5], other: [0.16, 0.36, -0.42], yaw: -1.2, pitch: 0.1 },
        ],
    },
};
