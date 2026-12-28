import type { CarriageMoment, RangedGrip, WeaponMove } from '../moveTypes.ts';

/** What both ways around share: up on the foot under the weapon, and down on both for the shot. */
const onOneFoot: readonly CarriageMoment[] = [
    { at: -0.85, sink: 0.09, legs: 1 },
    { at: -0.6, sink: 0.02, raise: 0.75, knee: 1.8, step: 0, rear: 0.14 },
    { at: -0.3, sink: 0, rise: 0.05, raise: 0.8, knee: 1.7, step: 0, legs: 1, rear: 0.16 },

    { at: -0.13, raise: 0.5, knee: 1.1 },
    { at: 0, sink: 0.09, rise: 0, raise: 0, knee: 0, step: -0.42, rear: 0, shift: 0.05 },
    { at: 0.12, sink: 0.13, shift: 0.07, step: -0.46 },
    { at: 0.55, sink: 0.08, shift: 0.04, step: -0.44, legs: 1 },
    ...[
        { at: -0.65, flare: 0.3 },
        { at: -0.35, flare: 0.55 },
        { at: 0, flare: 0.5 },
        { at: 0.3, flare: 0.2 },
        { at: 0.6, flare: 0 },
    ],
];

/** All the way around to the left, and the shot leaves as the arm comes round last. */
export const turningShot: WeaponMove<RangedGrip> = {
    then: 'turningShotBack',
    throws: { what: 'needle', at: [0] },
    body: [
        ...onOneFoot,
        { at: -0.85, spin: -0.02, turn: 0.2 },
        { at: -0.5, spin: 0.32, turn: -0.2 },
        { at: -0.2, spin: 0.8, turn: -0.3 },
        { at: 0, spin: 1, turn: 0.15, lean: 0.06 },
        { at: 0.14, turn: 0.32, lean: 0.08 },
        { at: 0.55, turn: 0.2, lean: 0.04 },
    ],
    hands: {
        // Close to the chest on the way, and out as they face them again.
        handgun: [
            { at: -0.5, hand: [0.26, 0.44, 0.18], other: [0.24, 0.38, -0.18], yaw: 0, pitch: 0.8 },
            { at: -0.2, hand: [0.36, 0.48, 0.24], other: [0.1, 0.36, -0.3], yaw: -0.3, pitch: 0.4 },
            { at: 0, hand: [0.54, 0.5, 0.1], other: [-0.1, 0.32, -0.44], yaw: 0, pitch: 0 },
            { at: 0.09, hand: [0.42, 0.58, 0.12], other: [-0.16, 0.3, -0.44], pitch: 0.55 },
            { at: 0.36, hand: [0.5, 0.5, 0.08], other: [-0.12, 0.26, -0.42], pitch: 0.04 },
            { at: 0.65, hand: [0.5, 0.49, 0.1], yaw: 0, pitch: 0 },
        ],
        // Held upright against the shoulder on the way, and levelled as they come round.
        longGun: [
            { at: -0.5, hand: [0.22, 0.32, 0.24], yaw: 0, pitch: 0.95, both: 1 },
            { at: -0.2, hand: [0.22, 0.34, 0.25], yaw: -0.2, pitch: 0.5, both: 1 },
            { at: 0, hand: [0.24, 0.35, 0.22], yaw: 0, pitch: 0, both: 1 },
            { at: 0.09, hand: [0.1, 0.42, 0.28], yaw: 0.05, pitch: 0.5, both: 1 },
            { at: 0.36, hand: [0.2, 0.34, 0.24], yaw: 0, pitch: 0.05, both: 1 },
            { at: 0.65, hand: [0.2, 0.33, 0.24], yaw: 0, pitch: 0, both: 1 },
            ...[
                { at: -0.85, turn: 0.2 },
                { at: -0.5, turn: -0.2 },
                { at: -0.2, turn: -0.25 },
                { at: 0, turn: -0.05, lean: 0.06 },
                { at: 0.1, turn: -0.3, lean: -0.1 },
                { at: 0.5, turn: -0.08, lean: 0.04 },
            ],
        ],
        // Its head draws the circle.
        staff: [
            {
                at: -0.5,
                hand: [0.26, 0.4, 0.42],
                other: [0.2, 0.36, -0.28],
                yaw: -0.45,
                pitch: 0.8,
            },
            {
                at: -0.2,
                hand: [0.32, 0.42, 0.42],
                other: [0.1, 0.34, -0.36],
                yaw: -0.4,
                pitch: 0.55,
            },
            { at: 0, hand: [0.45, 0.42, 0.3], other: [-0.1, 0.3, -0.44], yaw: 0, pitch: 0.35 },
            {
                at: 0.14,
                hand: [0.42, 0.4, 0.35],
                other: [-0.18, 0.28, -0.42],
                yaw: 0.08,
                pitch: 0.3,
            },
            {
                at: 0.55,
                hand: [0.4, 0.38, 0.33],
                other: [-0.1, 0.24, -0.4],
                yaw: 0.05,
                pitch: 0.55,
            },
        ],
        // As one throws a discus.
        deck: [
            { at: -0.5, hand: [0.1, 0.44, 0.5], other: [0.2, 0.42, -0.42], yaw: -1.3, pitch: 0.1 },
            { at: -0.2, hand: [0.16, 0.46, 0.52], other: [0.1, 0.4, -0.46], yaw: -1.2, pitch: 0.1 },
            {
                at: 0,
                hand: [0.52, 0.48, 0.12],
                other: [-0.1, 0.32, -0.44],
                yaw: -0.05,
                pitch: 0.04,
            },
            { at: 0.14, hand: [0.48, 0.5, 0.02], other: [-0.16, 0.28, -0.46], yaw: 0.5 },
            {
                at: 0.55,
                hand: [0.45, 0.45, 0.06],
                other: [-0.1, 0.24, -0.42],
                yaw: 0.35,
                pitch: 0.2,
            },
            ...[
                { at: -0.5, roll: 1.57 },
                { at: 0.55, roll: 1.4 },
            ],
        ],
        needle: [
            {
                at: -0.5,
                hand: [0.06, 0.5, 0.48],
                other: [0.22, 0.44, -0.42],
                yaw: -0.8,
                pitch: 0.1,
            },
            {
                at: -0.2,
                hand: [0.1, 0.56, 0.48],
                other: [0.14, 0.42, -0.46],
                yaw: -0.6,
                pitch: 0.1,
            },
            { at: 0, hand: [0.52, 0.52, 0.12], other: [-0.1, 0.32, -0.44], yaw: 0, pitch: 0 },
            { at: 0.14, hand: [0.52, 0.44, 0.02], other: [-0.16, 0.28, -0.46], yaw: 0.3 },
            {
                at: 0.55,
                hand: [0.45, 0.38, 0.06],
                other: [-0.1, 0.24, -0.42],
                yaw: 0.2,
                pitch: -0.2,
            },
        ],
    },
};

/** Around the other way, with the back of the hand first. It begins where the other one ends. */
export const turningShotBack: WeaponMove<RangedGrip> = {
    then: 'turningShot',
    throws: { what: 'needle', at: [0] },
    body: [
        ...onOneFoot,
        { at: -0.85, spin: 0.02, turn: 0.1 },
        { at: -0.5, spin: -0.32, turn: 0.3 },
        { at: -0.2, spin: -0.8, turn: 0.4 },
        { at: 0, spin: -1, turn: 0.02, lean: 0.06 },
        { at: 0.14, turn: -0.3, lean: 0.07 },
        { at: 0.55, turn: -0.2, lean: 0.04 },
    ],
    hands: {
        handgun: [
            { at: -0.5, hand: [0.28, 0.44, 0.02], other: [0.18, 0.3, -0.28], yaw: 0.2, pitch: 0.8 },
            { at: -0.2, hand: [0.4, 0.48, -0.06], other: [0.1, 0.3, -0.36], yaw: 0.4, pitch: 0.4 },
            { at: 0, hand: [0.54, 0.5, 0.12], other: [-0.06, 0.32, -0.44], yaw: 0, pitch: 0 },
            { at: 0.09, hand: [0.42, 0.58, 0.18], other: [0, 0.3, -0.44], pitch: 0.55 },
            { at: 0.36, hand: [0.5, 0.5, 0.18], other: [0.04, 0.26, -0.42], pitch: 0.04 },
            { at: 0.65, hand: [0.5, 0.49, 0.18], yaw: 0, pitch: 0 },
        ],
        longGun: [
            { at: -0.5, hand: [0.24, 0.32, 0.2], yaw: 0.2, pitch: 0.95, both: 1 },
            { at: -0.2, hand: [0.24, 0.34, 0.18], yaw: 0.3, pitch: 0.5, both: 1 },
            { at: 0, hand: [0.24, 0.35, 0.22], yaw: 0, pitch: 0, both: 1 },
            { at: 0.09, hand: [0.1, 0.42, 0.28], yaw: 0.05, pitch: 0.5, both: 1 },
            { at: 0.36, hand: [0.2, 0.34, 0.24], yaw: 0, pitch: 0.05, both: 1 },
            { at: 0.65, hand: [0.2, 0.33, 0.24], yaw: 0, pitch: 0, both: 1 },
        ],
        staff: [
            {
                at: -0.5,
                hand: [0.38, 0.42, -0.06],
                other: [-0.06, 0.3, -0.4],
                yaw: 1.15,
                pitch: 0.8,
            },
            {
                at: -0.2,
                hand: [0.42, 0.42, -0.08],
                other: [-0.1, 0.3, -0.42],
                yaw: 1.15,
                pitch: 0.6,
            },
            { at: 0, hand: [0.46, 0.42, 0.28], other: [-0.02, 0.32, -0.44], yaw: 0, pitch: 0.35 },
            { at: 0.14, hand: [0.4, 0.42, 0.34], other: [0.1, 0.32, -0.4], yaw: -0.12, pitch: 0.3 },
            {
                at: 0.55,
                hand: [0.38, 0.38, 0.32],
                other: [0.1, 0.26, -0.36],
                yaw: -0.08,
                pitch: 0.6,
            },
        ],
        deck: [
            {
                at: -0.5,
                hand: [0.3, 0.44, -0.2],
                other: [-0.06, 0.34, -0.44],
                yaw: 1.4,
                pitch: 0.1,
            },
            {
                at: -0.2,
                hand: [0.32, 0.46, -0.22],
                other: [-0.1, 0.34, -0.46],
                yaw: 1.3,
                pitch: 0.1,
            },
            { at: 0, hand: [0.53, 0.48, 0.1], other: [-0.02, 0.34, -0.44], yaw: 0.05, pitch: 0.04 },
            { at: 0.14, hand: [0.38, 0.5, 0.4], other: [0.1, 0.34, -0.4], yaw: -0.8 },
            {
                at: 0.55,
                hand: [0.36, 0.44, 0.38],
                other: [0.12, 0.28, -0.36],
                yaw: -0.7,
                pitch: 0.2,
            },
            ...[
                { at: -0.5, roll: 1.57 },
                { at: 0.55, roll: 1.4 },
            ],
        ],
        needle: [
            { at: -0.5, hand: [0.3, 0.48, -0.2], other: [-0.06, 0.34, -0.44], yaw: 1, pitch: 0.1 },
            {
                at: -0.2,
                hand: [0.32, 0.5, -0.22],
                other: [-0.1, 0.34, -0.46],
                yaw: 0.8,
                pitch: 0.1,
            },
            { at: 0, hand: [0.53, 0.5, 0.1], other: [-0.02, 0.34, -0.44], yaw: 0, pitch: 0 },
            { at: 0.14, hand: [0.4, 0.48, 0.38], other: [0.1, 0.34, -0.4], yaw: -0.6 },
            { at: 0.55, hand: [0.34, 0.4, 0.38], other: [0.12, 0.28, -0.36], yaw: -0.5, pitch: 0 },
        ],
    },
};
