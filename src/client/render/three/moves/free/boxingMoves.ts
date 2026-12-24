import type { FreeMove } from '../moveTypes.ts';

/** How high a body with four legs stands on its hind ones to box. */
const UP = 0.58;

/** Up on the hind legs, slowly, and then one front hoof straight out, right on the nose. Two legs use a palm. */
export const boop: FreeMove = {
    onFourLegs: [
        { at: -0.4, rear: UP + 0.04, paw: 0, lean: -0.08, turn: -0.3, shift: -0.05 },
        { at: 0, rear: UP - 0.05, paw: -1, lean: 0.16, turn: 0.24, shift: 0.12 },
        { at: 0.25, rear: UP - 0.06, paw: -1, lean: 0.14, turn: 0.26, shift: 0.1 },
        { at: 0.65, rear: UP * 0.5, paw: 0, lean: 0.04, turn: 0.08, shift: 0.02 },
        // Fists up, like anyone who means it.
        { at: -0.4, hand: [0.24, 0.5, 0.24], other: [0.24, 0.5, -0.24] },
        { at: 0.5, hand: [0.24, 0.48, 0.24], other: [0.24, 0.48, -0.24] },
    ],
    moments: [
        { at: -0.4, hand: [0.2, 0.34, 0.3], other: [0.08, 0.5, -0.28], turn: -0.34 },
        { at: 0, hand: [0.12, 0.32, 0.34], other: [0.56, 0.62, -0.06], turn: 0.3 },
        { at: 0.2, hand: [0.12, 0.32, 0.34], other: [0.6, 0.62, -0.04], turn: 0.34 },
        { at: 0.6, hand: [0.18, 0.34, 0.3], other: [0.26, 0.5, -0.22], turn: 0.1 },
        ...[
            { at: -0.4, sink: 0.05, step: -0.12, shift: -0.03 },
            { at: 0, sink: 0.04, step: -0.24, shift: 0.07, lean: 0.08 },
            { at: 0.6, sink: 0.04, step: -0.16, shift: 0.02, lean: 0.03 },
        ],
    ],
};

/**
 * Up and still, while the front hooves go like on a small punching bag, or the fists of someone with two
 * legs. It stays like that for as long as the skill goes on, as its end is where it stops.
 */
export const hoofDrum: FreeMove = {
    onFourLegs: [
        { at: -0.35, rear: UP + 0.03, drum: 0, lean: -0.04, shift: -0.03 },
        { at: 0, rear: UP, drum: 1, lean: 0.1, shift: 0.05 },
        { at: 1, rear: UP, drum: 1, lean: 0.1, shift: 0.05 },
        { at: -0.35, hand: [0.2, 0.46, 0.25], other: [0.2, 0.46, -0.25] },
        { at: 1, hand: [0.22, 0.48, 0.23], other: [0.22, 0.48, -0.23] },
    ],
    moments: [
        { at: -0.35, hand: [0.24, 0.5, 0.16], other: [0.24, 0.5, -0.16], drum: 0, sink: 0.04 },
        { at: 0, hand: [0.36, 0.56, 0.1], other: [0.36, 0.56, -0.1], drum: 1 },
        { at: 1, hand: [0.36, 0.56, 0.1], other: [0.36, 0.56, -0.1], drum: 1 },
        { at: 0, sink: 0.06, step: -0.2, shift: 0.05, lean: 0.08 },
        { at: 1, sink: 0.06, step: -0.2, shift: 0.05, lean: 0.08 },
    ],
};
