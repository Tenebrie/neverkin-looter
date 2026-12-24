import type { MeleeGrip, WeaponMove } from '../moveTypes.ts';

/**
 * Up into the air, and straight down into the ground with all their weight, landing as it hits. They
 * stay down on one knee for a moment. Four legs rear up for it instead, with the hind ones on the ground.
 */
export const plunge: WeaponMove<MeleeGrip> = {
    sticks: { grips: ['blade', 'pole', 'needle'], from: 0.1, until: 0.45, free: 0.75, pull: 0.4 },
    bodyOnFourLegs: [
        { at: 0, rise: 0 },
        { at: -0.8, rear: 0.12 },
        { at: -0.4, rear: 0.72 },
        { at: -0.25, rear: 0.62 },
        { at: 0, rear: 0.1 },
        { at: 0.08, rear: 0 },
    ],
    body: [
        { at: -0.8, turn: -0.1, lean: 0.16, sink: 0.2, shift: -0.02, step: 0.06 },
        { at: -0.4, turn: -0.15, lean: -0.16, sink: 0, shift: 0, step: 0.1 },
        { at: 0, turn: 0.08, lean: 0.34, sink: 0.24, shift: 0.1, step: 0.5 },
        { at: 0.12, turn: 0.12, lean: 0.44, sink: 0.42, shift: 0.12, step: 0.56 },
        { at: 0.45, turn: 0.1, lean: 0.42, sink: 0.4, shift: 0.12, step: 0.54 },
        // Up again, leaning back to pull.
        { at: 0.75, turn: -0.12, lean: -0.02, sink: 0.12, shift: -0.04, step: 0.4 },
        ...[
            { at: -0.8, rise: 0, raise: 0, knee: 0, legs: 1, rear: 0, flare: 0 },
            { at: -0.4, rise: 0.5, raise: 0.9, knee: 1.7, rear: 0.4, flare: 0.3 },
            { at: -0.2, rise: 0.42, raise: 0.7, knee: 1.3, rear: 0.32, flare: 0.5 },
            { at: 0, rise: 0, raise: 0, knee: 0, rear: 0, flare: 0.5 },
            { at: 0.2, flare: 0 },
            { at: 0.7, legs: 1, flare: 0 },
        ],
    ],
    hands: {
        // Turned over, with both hands on the grip.
        blade: [
            { at: -0.4, hand: [0.2, 0.96, 0.08], yaw: 0, pitch: -1.1, both: 1 },
            { at: 0, hand: [0.5, 0.38, 0.06], yaw: -0.1, pitch: -1.05, both: 1 },
            { at: 0.12, hand: [0.52, 0.28, 0.08], yaw: -0.15, pitch: -1.05, both: 1 },
            { at: 0.45, hand: [0.51, 0.28, 0.08], yaw: -0.15, pitch: -1.05, both: 1 },
            { at: 0.75, hand: [0.4, 0.5, 0.12], yaw: -0.15, pitch: -1.05, both: 1 },
        ],
        pole: [
            { at: -0.4, hand: [-0.1, 0.9, 0.32], yaw: 0, pitch: -0.6 },
            { at: 0, hand: [0.1, 0.52, 0.29], yaw: 0, pitch: -0.75 },
            { at: 0.12, hand: [0.14, 0.44, 0.27], yaw: 0, pitch: -0.72 },
            { at: 0.45, hand: [0.13, 0.45, 0.27], yaw: 0, pitch: -0.72 },
            { at: 0.75, hand: [-0.06, 0.5, 0.29], yaw: 0, pitch: -0.72 },
        ],
        // The fist goes into the ground.
        fist: [
            { at: -0.4, hand: [-0.02, 0.96, 0.2], other: [0.36, 0.56, -0.18] },
            { at: 0, hand: [0.44, 0.1, 0.1], other: [0, 0.3, -0.42] },
            { at: 0.12, hand: [0.5, 0.06, 0.18], other: [-0.24, 0.46, -0.44] },
            { at: 0.6, hand: [0.5, 0.06, 0.18], other: [-0.2, 0.42, -0.44] },
        ],
        deck: [
            { at: -0.4, hand: [0, 0.98, 0.18], other: [0.36, 0.5, -0.18], yaw: 0, pitch: 1.6 },
            { at: 0, hand: [0.46, 0.14, 0.08], other: [0, 0.32, -0.42], yaw: 0, pitch: -0.6 },
            {
                at: 0.12,
                hand: [0.48, 0.1, 0.16],
                other: [-0.24, 0.46, -0.44],
                yaw: 0,
                pitch: -0.9,
            },
            { at: 0.6, hand: [0.48, 0.1, 0.16], other: [-0.2, 0.42, -0.44], yaw: 0, pitch: -0.9 },
        ],
        needle: [
            { at: -0.4, hand: [0.06, 0.98, 0.16], other: [0.36, 0.52, -0.18], yaw: 0, pitch: -0.7 },
            { at: 0, hand: [0.46, 0.2, 0.08], other: [0, 0.34, -0.42], yaw: 0, pitch: -1.3 },
            {
                at: 0.12,
                hand: [0.48, 0.14, 0.16],
                other: [-0.24, 0.48, -0.44],
                yaw: 0,
                pitch: -1.3,
            },
            { at: 0.45, hand: [0.48, 0.14, 0.16], other: [-0.2, 0.44, -0.44], yaw: 0, pitch: -1.3 },
            { at: 0.75, hand: [0.4, 0.4, 0.2], other: [-0.06, 0.24, -0.4], yaw: 0, pitch: -1.3 },
        ],
    },
};
