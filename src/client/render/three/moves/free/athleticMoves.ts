import type { FreeMove, Moment } from '../moveTypes.ts';

/** A spear over the shoulder, thrown with the whole body. Four legs rear up for it. */
export const toss: FreeMove = {
    throws: { what: 'pole', at: [0] },
    moments: [
        { at: -0.35, hand: [-0.22, 0.76, 0.32], other: [0.46, 0.6, -0.14], yaw: 0, pitch: 0.14 },
        { at: -0.1, hand: [-0.2, 0.78, 0.32], other: [0.44, 0.58, -0.16], yaw: 0, pitch: 0.12 },
        { at: 0, hand: [0.36, 0.78, 0.16], other: [0.16, 0.36, -0.34], yaw: 0, pitch: 0.02 },
        { at: 0.12, hand: [0.5, 0.36, -0.02], other: [-0.1, 0.22, -0.4], yaw: 0, pitch: -0.4 },
        { at: 0.5, hand: [0.34, 0.2, -0.02], other: [-0.08, 0.2, -0.38], yaw: 0, pitch: -0.3 },
        ...[
            { at: -0.35, turn: -0.62, lean: -0.16, shift: -0.12, sink: 0.05, step: -0.3 },
            { at: -0.1, turn: -0.6, lean: -0.14, shift: -0.08, sink: 0.05, step: -0.5 },
            { at: 0, turn: 0.3, lean: 0.14, shift: 0.12, sink: 0.05, step: -0.52, flare: 0.15 },
            { at: 0.12, turn: 0.65, lean: 0.32, shift: 0.22, sink: 0.1, step: -0.52, flare: 0.25 },
            { at: 0.5, turn: 0.45, lean: 0.2, shift: 0.16, sink: 0.07, step: -0.5 },
        ],
        ...[
            { at: -0.4, rear: 0.3 },
            { at: -0.08, rear: 0.45 },
            { at: 0.12, rear: 0.3 },
            { at: 0.5, rear: 0 },
        ],
    ],
};

/** Around with the back to them, a kick that sends them flying, and on around, all in one turn. */
export const kick: FreeMove = {
    moments: [
        { at: -0.45, hand: [0.3, 0.36, 0.22], other: [0.3, 0.38, -0.2] },
        { at: 0, hand: [0.36, 0.3, 0.3], other: [0.34, 0.3, -0.32] },
        { at: 0.2, hand: [0.36, 0.3, 0.3], other: [0.34, 0.3, -0.32] },
        { at: 0.6, hand: [0.22, 0.24, 0.3], other: [0.2, 0.26, -0.3] },
        ...[
            { at: -0.45, spin: 0.24, raise: 0.5, knee: 1.5 },
            { at: 0, spin: 0.5, raise: -1.45, knee: 0.05 },
            { at: 0.14, spin: 0.58, raise: -1.4, knee: 0.1 },
            { at: 0.5, spin: 0.88, raise: -0.1, knee: 0.4 },
            { at: 0.8, spin: 1, raise: 0, knee: 0 },
        ],
        ...[
            { at: -0.45, sink: 0.08, lean: 0.22, legs: 1, rear: -0.2, flare: 0.15 },
            { at: 0, sink: 0.05, lean: 0.62, shift: 0.1, rear: -0.62, flare: 0.35 },
            { at: 0.14, sink: 0.05, lean: 0.58, shift: 0.1, rear: -0.56, flare: 0.3, legs: 1 },
            { at: 0.5, sink: 0.06, lean: 0.12, rear: -0.1, legs: 0.6 },
            { at: 0.7, rear: 0 },
        ],
    ],
};

/**
 * How high a leap is, in metres: off the ground at once, as fast as they will come down again, as anything
 * thrown flies. Between leaving the ground and landing on it, nothing pushes them.
 */
const FLIGHT: readonly Moment[] = [
    { at: 0.1, rise: 0 },
    { at: 0.16, rise: 0.36 },
    { at: 0.28, rise: 0.84 },
    { at: 0.45, rise: 1.1 },
    { at: 0.62, rise: 0.84 },
    { at: 0.74, rise: 0.36 },
    { at: 0.8, rise: 0 },
];

/**
 * The same on four legs. They push for a while, nothing holds her in between, and they catch her again:
 * `legs` is the part of it for either. In between she is as high as `high`, and in bent legs at both ends.
 */
const BOUND = { from: 0.05, to: 0.94, legs: 0.2, deep: 0.17, caught: 0.12, high: 0.68, parts: 14 };

/** How high she is, from 0 to 1, when `part` of it is over. */
function getBoundHeight(part: number): number {
    const { legs } = BOUND;
    const early = Math.min(part, 1 - part);
    // As fast as it gets at the end of the push, and then slower and slower until the middle.
    const pushed = Math.min(early, legs) ** 2 / (2 * legs);
    const flying = Math.max(0, early - legs);
    const risen = pushed + flying - flying ** 2 / (1 - 2 * legs);
    return risen / (legs / 2 + (1 - 2 * legs) / 4);
}

const FLIGHT_ON_FOUR: readonly Moment[] = [
    { at: 0, rise: 0 },
    ...Array.from({ length: BOUND.parts + 1 }, (_, index) => {
        const part = index / BOUND.parts;
        const low = part < 0.5 ? BOUND.deep : BOUND.caught;
        return {
            at: BOUND.from + (BOUND.to - BOUND.from) * part,
            rise: (BOUND.high + low) * getBoundHeight(part) - low,
        };
    }),
    { at: 1, rise: -BOUND.caught * 0.8 },
];

/**
 * Down with both arms behind them, and off with everything they have: the arms swing ahead, one knee comes
 * up and the other leg stays behind, stretched from the push. They land on the leg ahead, and sink into it.
 */
export const leap: FreeMove = {
    onFourLegs: [
        ...FLIGHT_ON_FOUR,
        // She sits back into her haunches with her front up, and is thrown ahead by them.
        { at: 0, hand: [0.1, 0.18, 0.36], other: [0.1, 0.18, -0.36], lean: 0 },
        { at: 0.07, hand: [0.04, 0.2, 0.38], other: [0.04, 0.2, -0.38], lean: 0.12 },
        { at: 0.22, hand: [0.16, 0.26, 0.38], other: [0.18, 0.28, -0.38], lean: 0.3 },
        { at: 0.52, hand: [0.18, 0.34, 0.42], other: [0.2, 0.36, -0.42], lean: 0.14 },
        { at: 0.8, hand: [0.1, 0.28, 0.42], other: [0.12, 0.28, -0.42], lean: -0.02 },
        { at: 1, hand: [0.12, 0.2, 0.38], other: [0.12, 0.2, -0.38], lean: 0.12 },
        ...[
            { at: 0, rear: 0, legs: 1, raise: 0, knee: 0, flare: 0 },
            { at: 0.07, rear: 0.3 },
            { at: 0.16, rear: 0.34, raise: 0, knee: 0.1 },
            { at: 0.31, rear: 0.22, raise: -0.6, knee: 0.05, flare: 0.1 },
            { at: 0.52, rear: 0.02, raise: -0.5, knee: 0.5, flare: 0.3 },
            { at: 0.74, rear: -0.14, raise: -0.05, knee: 0.9, flare: 0.4 },
            { at: 0.9, rear: -0.06, raise: 0.3, knee: 0.7, flare: 0.25 },
            { at: 0.97, rear: 0 },
            { at: 1, rear: 0, raise: 0, knee: 0, legs: 0.8 },
        ],
    ],
    moments: [
        ...FLIGHT,
        {
            at: -0.35,
            hand: [-0.26, 0.14, 0.32],
            other: [-0.26, 0.14, -0.32],
            sink: 0.24,
            lean: 0.36,
        },
        { at: 0, hand: [-0.32, 0.18, 0.34], other: [-0.32, 0.18, -0.34], sink: 0.28, lean: 0.42 },
        { at: 0.14, hand: [0.34, 0.46, 0.4], other: [0.42, 0.66, -0.24], sink: 0, lean: 0.24 },
        { at: 0.45, hand: [0.12, 0.5, 0.46], other: [0.26, 0.56, -0.42], sink: 0, lean: 0.16 },
        { at: 0.74, hand: [-0.06, 0.44, 0.48], other: [0.06, 0.46, -0.48], sink: 0, lean: 0.12 },
        { at: 0.88, hand: [-0.12, 0.22, 0.4], other: [0.22, 0.22, -0.36], sink: 0.32, lean: 0.4 },
        ...[
            { at: -0.35, step: 0.1, raise: 0, knee: 0, legs: 1, flare: 0 },
            { at: 0, step: 0.14, raise: 0, knee: 0 },
            { at: 0.14, step: 0.5, raise: -0.7, knee: 0.1, flare: 0.1 },
            { at: 0.45, step: 0.75, raise: -1, knee: 0.75, flare: 0.45 },
            { at: 0.74, step: 0.75, raise: -0.6, knee: 0.9, flare: 0.6 },
            { at: 0.88, step: 0.6, raise: 0, knee: 0, legs: 1, flare: 0.3 },
        ],
    ],
};
