import { describe, expect, it } from 'vitest';
import type { Move } from '../../../../sim/vfx.ts';
import { allMoves, getClip, MOVE_NAMES } from './allMoves.ts';
import { sampleTrack } from './moveCurves.ts';
import { freeMoves } from './freeMoves.ts';
import { meleeMoves } from './meleeMoves.ts';
import type { Grip, Moment } from './moveTypes.ts';
import { GRIPS } from './moveTypes.ts';
import { rangedMoves } from './rangedMoves.ts';

const listNames = (moves: object) => Object.keys(moves) as Move[];
const MOVES = {
    melee: listNames(meleeMoves),
    ranged: listNames(rangedMoves),
    free: listNames(freeMoves),
};

const ALL_GRIPS = Object.keys(GRIPS) as Grip[];

it.each(ALL_GRIPS)(
    'has every move of its kinds for a %s, and every one without a weapon',
    (grip) => {
        const kinds: readonly string[] = GRIPS[grip];
        for (const kind of ['melee', 'ranged'] as const)
            for (const move of MOVES[kind])
                expect(getClip(move, grip) !== undefined, move).toBe(kinds.includes(kind));
        for (const move of MOVES.free) expect(getClip(move, grip), move).toBeDefined();
    },
);

describe.each(MOVE_NAMES)('%s', (name) => {
    const move = allMoves[name];
    const parts: (readonly Moment[])[] =
        'hands' in move ? [move.body, ...Object.values(move.hands)] : [move.moments];

    it('says each thing once for each moment, within the move', () => {
        for (const moments of parts) {
            const said = moments.flatMap(({ at, ...rest }) =>
                Object.keys(rest).map((channel) => `${channel} at ${at}`),
            );
            expect(said).toEqual([...new Set(said)]);
            for (const { at } of moments) expect(Math.abs(at)).toBeLessThanOrEqual(1);
        }
    });

    it('is followed by something that the same hands can do', () => {
        for (const grip of ALL_GRIPS) {
            const clip = getClip(name, grip);
            if (clip?.then) expect(getClip(clip.then, grip), grip).toBeDefined();
        }
    });

    it('turns around itself by whole turns, so that it ends facing where it began', () => {
        for (const grip of ALL_GRIPS) {
            const turns = getClip(name, grip)?.tracks.spin?.values.at(-1) ?? 0;
            expect(turns % 1).toBeCloseTo(0);
        }
    });
});

it('strikes with one front hoof and then the other, on four legs only', () => {
    const [right, left] = [getClip('lash', 'fist', 4), getClip('lashBack', 'fist', 4)];
    const strikeOf = (clip: typeof right) => {
        const { ats = [], values = [] } = clip?.tracks.paw ?? {};
        return values[ats.indexOf(0)];
    };
    expect(strikeOf(right)).toBe(1);
    expect(strikeOf(left)).toBe(-1);
    expect(getClip('lash', 'fist')?.tracks.paw).toBeUndefined();
    // The others do the same as on two.
    expect(getClip('whirl', 'fist', 4)).toEqual(getClip('whirl', 'fist'));
});

it('a leap on two legs leaves the ground at once, and flies as if thrown', () => {
    const rise = getClip('leap', 'fist', 2)?.tracks.rise;
    if (!rise) throw new Error('Never leaves the ground');
    const read = (at: number) => sampleTrack(rise, at, { windup: 0.2, recovery: 0.42 });
    // Without a wind-up in the game, there is little time to push off.
    expect(read(0.08)).toBeCloseTo(0);
    expect(read(0.2)).toBeGreaterThan(0.4);
    // As high on the way down as on the way up.
    for (const from of [0.05, 0.15, 0.25])
        expect(read(0.45 - from)).toBeCloseTo(read(0.45 + from), 1);
    expect(read(0.82)).toBeCloseTo(0);
});

it('a leap on four legs is pushed off from bent legs, and caught by them', () => {
    const rise = getClip('leap', 'fist', 4)?.tracks.rise;
    if (!rise) throw new Error('Never leaves the ground');
    const read = (at: number) => sampleTrack(rise, at, { windup: 0, recovery: 0.54 });
    expect(read(0)).toBeCloseTo(0);
    expect(read(0.11)).toBeLessThan(-0.12);
    expect(read(0.94)).toBeLessThan(-0.08);
    // It takes her a while to push, and in between she flies as if thrown.
    expect(read(0.16)).toBeLessThan(0);
    const highest = read(0.525);
    expect(highest).toBeGreaterThan(0.6);
    expect(highest - read(0.525 + 0.2)).toBeCloseTo((highest - read(0.525 + 0.1)) * 4, 1);
});
