import type { FreeMove } from '../moveTypes.ts';

/** An arm swept up and pointed ahead, chest out and the other hand on the hip: off you go. */
export const command: FreeMove = {
    moments: [
        { at: -0.4, hand: [-0.06, 0.98, 0.34], other: [0.1, 0.1, -0.27], turn: -0.4, lean: -0.12 },
        { at: 0, hand: [0.44, 0.66, 0.2], other: [0.06, 0.08, -0.25], turn: 0.25, lean: 0.03 },
        { at: 0.14, hand: [0.54, 0.56, 0.16], other: [0.04, 0.08, -0.25], turn: 0.42, lean: -0.02 },
        { at: 0.62, hand: [0.52, 0.57, 0.17], other: [0.04, 0.08, -0.25], turn: 0.38, lean: -0.06 },
        ...[
            { at: -0.4, sink: 0, shift: -0.05, step: 0.08, bow: -0.14 },
            { at: 0, sink: 0.05, shift: 0.1, step: 0.42, bow: 0, flare: 0.1 },
            { at: 0.14, sink: 0.03, shift: 0.13, step: 0.44, bow: -0.08, flare: 0.25 },
            { at: 0.62, sink: 0.01, shift: 0.1, step: 0.42, bow: -0.12 },
        ],
        ...[
            { at: -0.4, yaw: 0, pitch: 1.2 },
            { at: 0, pitch: 0.3 },
            { at: 0.14, pitch: 0.05 },
            { at: 0.62, yaw: 0, pitch: 0.08 },
        ],
        ...[
            { at: -0.25, rear: 0.3 },
            { at: 0.14, rear: 0 },
        ],
    ],
};

/**
 * Behind both forearms, or what is in the hands, low and braced for as long as it lasts. They settle
 * deeper into it once, slowly.
 */
export const guard: FreeMove = {
    moments: [
        { at: -0.35, hand: [0.3, 0.62, 0.16], other: [0.28, 0.58, -0.18], sink: 0.16 },
        { at: 0, hand: [0.29, 0.74, 0.05], other: [0.24, 0.7, -0.08], sink: 0.26 },
        { at: 0.4, hand: [0.27, 0.71, 0.06], other: [0.22, 0.67, -0.09], sink: 0.3 },
        { at: 0.85, hand: [0.29, 0.74, 0.05], other: [0.24, 0.7, -0.08], sink: 0.27 },
        ...[
            { at: 0, turn: -0.42, lean: 0.24, bow: 0.2, shift: -0.02, step: -0.46, flare: 0.15 },
            { at: 0.4, turn: -0.46, lean: 0.28, bow: 0.24, shift: -0.05, flare: 0.1 },
            {
                at: 0.85,
                turn: -0.42,
                lean: 0.24,
                bow: 0.18,
                shift: -0.02,
                step: -0.46,
                flare: 0.12,
            },
        ],
        ...[
            { at: 0, yaw: 1.1, pitch: 0.45 },
            { at: 0.85, yaw: 1.1, pitch: 0.45 },
        ],
    ],
};
