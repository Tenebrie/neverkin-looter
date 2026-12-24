import type { FreeMove, Moment } from '../moveTypes.ts';

/** How high a body with four legs stands on its hind ones, for as long as it goes on boxing. */
const UP = 0.58;

/**
 * A quick jab with one front hoof, while the other one guards: the right one, or the left one for -1. Once
 * up, it stays up between two of them, and the shoulders swing from one to the next. The arms stay out of it.
 */
const punch = (side: 1 | -1, isUp: boolean): readonly Moment[] => [
    ...(isUp ? [{ at: -1, rear: UP - 0.06, turn: -0.2 * side, lean: 0.08 }] : []),
    { at: -0.4, rear: UP + 0.04, paw: 0, lean: -0.06, turn: 0.3 * side, shift: -0.04 },
    { at: 0, rear: UP - 0.05, paw: side, lean: 0.16, turn: -0.22 * side, shift: 0.1 },
    { at: 0.2, rear: UP - 0.06, paw: side, lean: 0.14, turn: -0.24 * side, shift: 0.08 },
    { at: 0.6, rear: UP, paw: 0, lean: 0.04, turn: -0.12 * side, shift: 0.02 },
    { at: 1, rear: UP - 0.02 },
    // Fists up, like anyone who means it.
    { at: -0.4, hand: [0.24, 0.5, 0.24], other: [0.24, 0.5, -0.24] },
    { at: 0.6, hand: [0.24, 0.48, 0.24], other: [0.24, 0.48, -0.24] },
];

/** What two legs make of it: one palm after the other, right on the nose. */
const palm = {
    left: [
        { at: -0.4, hand: [0.2, 0.34, 0.3], other: [0.08, 0.5, -0.28], turn: -0.34 },
        { at: 0, hand: [0.12, 0.32, 0.34], other: [0.56, 0.62, -0.06], turn: 0.3 },
        { at: 0.2, hand: [0.12, 0.32, 0.34], other: [0.6, 0.62, -0.04], turn: 0.34 },
        { at: 0.6, hand: [0.18, 0.34, 0.3], other: [0.26, 0.5, -0.22], turn: 0.1 },
    ],
    right: [
        { at: -0.4, hand: [0.08, 0.5, 0.28], other: [0.22, 0.48, -0.24], turn: 0.34 },
        { at: 0, hand: [0.56, 0.62, 0.06], other: [0.14, 0.44, -0.3], turn: -0.3 },
        { at: 0.2, hand: [0.6, 0.62, 0.04], other: [0.14, 0.44, -0.3], turn: -0.34 },
        { at: 0.6, hand: [0.26, 0.5, 0.22], other: [0.2, 0.46, -0.26], turn: -0.1 },
    ],
} satisfies Record<string, readonly Moment[]>;
const footwork = (side: 1 | -1): readonly Moment[] => [
    { at: -0.4, sink: 0.05, step: -0.12 * side, shift: -0.03 },
    { at: 0, sink: 0.04, step: -0.24 * side, shift: 0.07, lean: 0.08 },
    { at: 0.6, sink: 0.04, step: -0.16 * side, shift: 0.02, lean: 0.03 },
];

/** Up on the hind legs, with the first hoof out. */
export const boop: FreeMove = {
    then: 'boopRight',
    onFourLegs: punch(-1, false),
    moments: [...palm.left, ...footwork(1)],
};

/** And the next one, for as long as anyone is still asking for it. */
export const boopRight: FreeMove = {
    then: 'boopLeft',
    onFourLegs: punch(1, true),
    moments: [...palm.right, ...footwork(-1)],
};

export const boopLeft: FreeMove = {
    then: 'boopRight',
    onFourLegs: punch(-1, true),
    moments: [...palm.left, ...footwork(1)],
};
