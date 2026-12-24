import type { FreeMove, Moment } from '../moveTypes.ts';

/** Up on the hind legs, and a front hoof right on the nose: the right one, or the left one for -1. */
const boopWith = (side: 1 | -1): readonly Moment[] => [
    { at: -0.4, hand: [0.22, 0.34, 0.36], other: [0.22, 0.34, -0.36], turn: 0.18 * side },
    { at: 0, hand: [0.04, 0.3, 0.42], other: [0.04, 0.3, -0.42], turn: -0.12 * side },
    { at: 0.5, hand: [0.08, 0.2, 0.38], other: [0.08, 0.2, -0.38], turn: -0.08 * side },
    { at: -0.4, rear: 0.36, paw: 0, lean: -0.04 },
    { at: 0, rear: 0.3, paw: side, lean: 0.14 },
    { at: 0.16, rear: 0.28, paw: side, lean: 0.16 },
    { at: 0.5, rear: 0.12, paw: 0, lean: 0.06 },
    { at: 0.75, rear: 0 },
];

/** One arm drawn across, and thrown out ahead, with something long in its hand. */
export const lash: FreeMove = {
    then: 'lashBack',
    onFourLegs: boopWith(1),
    moments: [
        { at: -0.45, hand: [0.18, 0.42, -0.24], yaw: 1.3, pitch: 0.1, turn: 0.58, shift: -0.03 },
        { at: 0, hand: [0.46, 0.46, -0.02], other: [0.1, 0.24, -0.4], yaw: 0.35, turn: 0.1 },
        { at: 0.18, hand: [0.57, 0.48, 0.18], other: [-0.08, 0.32, -0.42], yaw: -0.15, turn: -0.5 },
        { at: 0.5, hand: [0.5, 0.46, 0.24], other: [-0.08, 0.32, -0.42], yaw: -0.3, turn: -0.5 },
        ...[
            { at: -0.45, sink: 0.04, step: 0.08 },
            { at: 0, sink: 0.03, shift: 0.06, step: 0.28, lean: 0.05, flare: 0.08 },
            { at: 0.18, shift: 0.08, step: 0.32, lean: 0.03, flare: 0.22, pitch: 0 },
            { at: 0.5, shift: 0.05, step: 0.3, pitch: 0.15 },
        ],
    ],
};

/** And back across, with the arm that is already out there. */
export const lashBack: FreeMove = {
    then: 'lash',
    onFourLegs: boopWith(-1),
    moments: [
        { at: -0.45, hand: [0.16, 0.54, 0.46], yaw: -1.2, pitch: 0.2, turn: -0.58, shift: -0.02 },
        { at: 0, hand: [0.5, 0.5, 0.16], other: [0.2, 0.3, -0.34], yaw: -0.2, turn: 0.02 },
        { at: 0.18, hand: [0.46, 0.44, -0.16], other: [0.06, 0.28, -0.44], yaw: 0.6, turn: 0.46 },
        { at: 0.5, hand: [0.36, 0.42, -0.22], other: [0, 0.28, -0.44], yaw: 0.9, turn: 0.5 },
        ...[
            { at: -0.45, sink: 0.03, step: 0.26 },
            { at: 0, sink: 0.03, shift: 0.06, step: 0.3, lean: 0.05, flare: 0.08 },
            { at: 0.18, shift: 0.08, step: 0.32, lean: 0.04, flare: 0.22, pitch: 0 },
            { at: 0.5, shift: 0.05, step: 0.3, pitch: 0.1 },
        ],
    ],
};

/** The same with both arms, all the way around. */
export const wideLash: FreeMove = {
    moments: [
        { at: -0.45, hand: [0.24, 0.4, -0.38], other: [0.3, 0.36, -0.4], yaw: 1.5, turn: 0.8 },
        { at: 0, hand: [0.48, 0.44, -0.04], other: [0.16, 0.42, -0.44], yaw: 0.3, turn: 0.25 },
        { at: 0.22, hand: [0.34, 0.52, 0.44], other: [0.02, 0.52, -0.5], yaw: -0.8, turn: -0.6 },
        { at: 0.6, hand: [0.26, 0.5, 0.5], other: [0, 0.5, -0.52], yaw: -1, turn: -0.65 },
        { at: 1, hand: [0.12, 0.2, 0.38], other: [0.08, 0.26, -0.42], yaw: -0.4, turn: -0.2 },
        ...[
            { at: -0.45, spin: 0.03, sink: 0.07, step: 0.1, pitch: 0.1 },
            { at: 0, spin: -0.1, sink: 0.02, shift: 0.05, step: 0.2, lean: 0.04, flare: 0.15 },
            { at: 0.22, spin: -0.5, rise: 0.03, sink: 0, step: 0.06, pitch: 0.1, flare: 0.45 },
            { at: 0.5, spin: -0.88, rise: 0.03, flare: 0.55 },
            { at: 0.75, spin: -1, rise: 0, step: 0.12, flare: 0.35 },
            { at: 1, flare: 0.05 },
        ],
    ],
};

/** A needle, thrown with two fingers. */
export const stitch: FreeMove = {
    throws: { what: 'needle', at: [0] },
    moments: [
        { at: -0.45, hand: [0.08, 0.62, 0.27], other: [0.38, 0.4, -0.22], pitch: 0.2, turn: -0.48 },
        { at: 0, hand: [0.48, 0.55, 0.13], other: [0.18, 0.38, -0.3], pitch: 0, turn: 0.12 },
        { at: 0.12, hand: [0.58, 0.49, 0.1], other: [0.05, 0.38, -0.34], pitch: -0.2, turn: 0.36 },
        { at: 0.45, hand: [0.52, 0.45, 0.12], other: [0.05, 0.36, -0.36], pitch: -0.1, turn: 0.32 },
        ...[
            { at: -0.45, yaw: 0, sink: 0.02, shift: -0.04, step: -0.1 },
            { at: 0, sink: 0.02, shift: 0.05, step: -0.26, lean: 0.05 },
            { at: 0.12, sink: 0.03, shift: 0.08, step: -0.28, lean: 0.08 },
            { at: 0.45, yaw: 0, shift: 0.05, step: -0.26, lean: 0.04 },
        ],
        ...[
            { at: -0.4, rear: 0.26 },
            { at: -0.15, rear: 0.3 },
            { at: 0.12, rear: 0 },
        ],
    ],
};
