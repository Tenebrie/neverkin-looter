import type { CarriageMoment, RangedGrip, WeaponMove } from '../moveTypes.ts';

/** Already looking up along the weapon while it waits, so that only the shot itself is left. */
const aimedUp: readonly CarriageMoment[] = [
    { at: -0.75, turn: -0.1, lean: 0.08, bow: 0, sink: 0.1, shift: -0.02, step: -0.2, rear: 0 },
    { at: -0.4, turn: -0.2, lean: -0.24, bow: -0.42, sink: 0.05, shift: -0.03, step: -0.42 },
    { at: 0, turn: -0.2, lean: -0.26, bow: -0.44, sink: 0.03, shift: -0.04, step: -0.42 },
    { at: 0.12, turn: -0.24, lean: -0.34, bow: -0.46, sink: 0.1, shift: -0.1, step: -0.46 },
    { at: 0.6, turn: -0.18, lean: -0.22, bow: -0.44, sink: 0.05, shift: -0.06, step: -0.44 },
    { at: -0.4, rear: 0.22 },
    { at: 0, rear: 0.24 },
    { at: 0.15, rear: 0.3 },
    { at: 0.75, rear: 0 },
];

/** Steeply up, for what comes down somewhere else. The eyes go after it, and four legs rear up for it. */
export const skyShot: WeaponMove<RangedGrip> = {
    throws: { what: 'needle', at: [0] },
    body: [
        { at: -0.5, turn: -0.1, lean: 0.1, bow: 0.1, sink: 0.12, shift: -0.02, step: -0.2 },
        { at: 0, turn: -0.2, lean: -0.26, bow: -0.42, sink: 0.03, shift: -0.04, step: -0.42 },
        { at: 0.12, turn: -0.24, lean: -0.32, bow: -0.46, sink: 0.08, shift: -0.09, step: -0.46 },
        { at: 0.6, turn: -0.18, lean: -0.22, bow: -0.44, sink: 0.05, shift: -0.06, step: -0.44 },
        ...[
            { at: -0.45, rear: 0 },
            { at: 0, rear: 0.26 },
            { at: 0.15, rear: 0.3 },
            { at: 0.75, rear: 0 },
        ],
    ],
    hands: {
        // Swung up with a straight back, held there, and pushed down into the shoulder.
        handgun: [
            ...aimedUp,
            { at: -0.75, hand: [0.4, 0.34, 0.24], other: [0.2, 0.24, -0.3], yaw: 0, pitch: 0.3 },
            { at: -0.4, hand: [0.34, 0.83, 0.17], other: [0, 0.36, -0.6], yaw: 0, pitch: 1.08 },
            { at: 0, hand: [0.35, 0.86, 0.16], other: [0, 0.38, -0.62], yaw: 0, pitch: 1.1 },
            { at: 0.09, hand: [0.27, 0.74, 0.25], other: [-0.06, 0.3, -0.62], pitch: 1.5 },
            { at: 0.35, hand: [0.33, 0.82, 0.18], pitch: 1.15 },
            { at: 0.6, hand: [0.32, 0.8, 0.18], other: [-0.02, 0.32, -0.58], yaw: 0, pitch: 1.1 },
        ],
        // The stock at the hip, and the muzzle at the clouds.
        longGun: [
            ...aimedUp,
            { at: -0.75, hand: [0.22, 0.28, 0.26], yaw: 0, pitch: 0.2, both: 1 },
            { at: -0.4, hand: [0.24, 0.42, 0.26], yaw: 0, pitch: 1, both: 1 },
            { at: 0, hand: [0.25, 0.44, 0.25], yaw: 0, pitch: 1.05, both: 1 },
            { at: 0.09, hand: [0.2, 0.3, 0.3], yaw: 0, pitch: 1.25, both: 1 },
            { at: 0.35, hand: [0.24, 0.4, 0.26], yaw: 0, pitch: 1.08, both: 1 },
            { at: 0.6, hand: [0.24, 0.4, 0.26], yaw: 0, pitch: 1.02, both: 1 },
        ],
        // Its head points at the clouds, and is thrust at them.
        staff: [
            ...aimedUp,
            {
                at: -0.4,
                hand: [0.28, 0.5, 0.32],
                other: [0.04, 0.36, -0.58],
                yaw: 0.05,
                pitch: 1.1,
            },
            { at: 0, hand: [0.36, 0.74, 0.28], other: [0, 0.38, -0.62], yaw: 0.05, pitch: 1.1 },
            { at: 0.1, hand: [0.34, 0.8, 0.28], other: [-0.06, 0.34, -0.62], pitch: 1.16 },
            {
                at: 0.6,
                hand: [0.34, 0.68, 0.3],
                other: [-0.02, 0.32, -0.58],
                yaw: 0.05,
                pitch: 1.2,
            },
        ],
        // Tossed up from the hip with an open hand.
        deck: [
            { at: -0.5, hand: [0, 0.02, 0.36], other: [0.26, 0.32, -0.26], yaw: 0, pitch: -0.4 },
            { at: 0, hand: [0.37, 0.82, 0.16], other: [0, 0.38, -0.62], yaw: 0, pitch: 1.1 },
            { at: 0.12, hand: [0.24, 0.96, 0.2], other: [-0.06, 0.34, -0.62], pitch: 1.4 },
            { at: 0.6, hand: [0.26, 0.84, 0.26], other: [-0.02, 0.32, -0.58], yaw: 0, pitch: 1.25 },
            ...[
                { at: -0.5, roll: 1.4 },
                { at: 0, roll: 1.57 },
                { at: 0.6, roll: 1.4 },
            ],
        ],
        // From behind the shoulder, along the other arm, which showed the way.
        needle: [
            { at: -0.45, hand: [-0.16, 0.5, 0.36], other: [0.34, 0.74, -0.2], yaw: 0, pitch: 0.95 },
            { at: 0, hand: [0.34, 0.86, 0.16], other: [0.02, 0.4, -0.6], yaw: 0, pitch: 1.1 },
            { at: 0.12, hand: [0.46, 0.68, 0.06], other: [-0.1, 0.32, -0.6], pitch: 0.6 },
            { at: 0.6, hand: [0.36, 0.48, 0.08], other: [-0.06, 0.3, -0.56], yaw: 0, pitch: 0.2 },
            ...[
                { at: -0.45, turn: -0.5, lean: -0.24 },
                { at: 0, turn: 0.1, lean: -0.2 },
                { at: 0.12, turn: 0.32, lean: -0.08 },
                { at: 0.6, turn: 0.24, lean: -0.08 },
            ],
        ],
    },
};
