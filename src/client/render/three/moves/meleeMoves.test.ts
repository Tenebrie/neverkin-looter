import { describe, expect, it } from 'vitest';
import type { MeleeMove } from '../../../../sim/vfx.ts';
import type { Clip } from './allMoves.ts';
import { getClip } from './allMoves.ts';
import { sampleTrack } from './moveCurves.ts';
import type { MeleeGrip } from './moveTypes.ts';
import { GRIPS } from './moveTypes.ts';

const LASTS = { windup: 0.12, recovery: 0.32 };
const MELEE_GRIPS = (Object.keys(GRIPS) as (keyof typeof GRIPS)[]).filter(
    (grip): grip is MeleeGrip => (GRIPS[grip] as readonly string[]).includes('melee'),
);

/** Where a channel of a move is at some moment. One that the move leaves alone is 0. */
const createReader = (name: MeleeMove, grip: MeleeGrip) => {
    const clip = getClip(name, grip);
    if (!clip) throw new Error(`No ${name} with a ${grip}`);
    return (channel: keyof Clip['tracks'], at: number) => {
        const track = clip.tracks[channel];
        return track ? sampleTrack(track, at, LASTS) : 0;
    };
};

describe.each(MELEE_GRIPS)('with a %s', (grip) => {
    it('a flurry hits at 0, 0.25 and 0.5, and the last one goes deepest', () => {
        const read = createReader('flurry', grip);
        /** How far ahead the hand is that does it, together with the hips. */
        const reach = (at: number) =>
            Math.max(read('handX', at), read('otherX', at)) + read('shift', at);
        const [first, second, third] = [reach(0), reach(0.25), reach(0.5)];
        for (const [before, hit] of [
            [-0.4, first],
            [0.13, second],
            [0.38, third],
        ] as const)
            expect(hit - reach(before), `after ${before}`).toBeGreaterThan(0.1);
        expect(third).toBeGreaterThan(Math.max(first, second));
    });

    it.each(['thrust', 'lunge', 'jab', 'lowJab'] as const)('a %s goes straight ahead', (name) => {
        const read = createReader(name, grip);
        // Long weapons go past the waist, as they would go through it otherwise.
        const line = grip === 'pole' ? 0.24 : 0;
        for (const at of [0, 0.12, 0.35]) {
            // The hand turns along with the chest.
            const turn = read('turn', at);
            const aside = read('handZ', at) * Math.cos(turn) - read('handX', at) * Math.sin(turn);
            expect(Math.abs(aside - line), `at ${at}`).toBeLessThan(0.12);
        }
    });

    it('a whirl turns once to the left, fastest around the hit, with the weapon level', () => {
        const read = createReader('whirl', grip);
        expect(read('spin', 1)).toBe(1);
        const getSpeed = (from: number, to: number) => {
            const seconds = (to - from) * (from < 0 ? LASTS.windup : LASTS.recovery);
            return (read('spin', to) - read('spin', from)) / seconds;
        };
        const atHit = getSpeed(-0.1, 0);
        expect(atHit).toBeGreaterThan(getSpeed(-0.9, -0.5));
        expect(atHit).toBeGreaterThan(getSpeed(0.4, 0.6));
        for (const at of [0, 0.15, 0.3]) expect(Math.abs(read('pitch', at))).toBeLessThan(0.1);
    });

    it('a plunge keeps the hind hooves of four legs on the ground', () => {
        const { rise, rear } = getClip('plunge', grip, 4)?.tracks ?? {};
        expect(rise?.values.every((value) => value === 0)).toBe(true);
        expect(Math.max(...(rear?.values ?? []))).toBeGreaterThan(0.6);
    });

    it('a plunge is in the air before the hit, lands with it and stays down until the weapon comes out', () => {
        const read = createReader('plunge', grip);
        expect(read('rise', -0.4)).toBeGreaterThan(0.3);
        for (const at of [0, 0.3, 1]) expect(read('rise', at)).toBeCloseTo(0);
        for (const at of [0.12, 0.3, 0.45]) expect(read('sink', at)).toBeGreaterThan(0.35);
    });

    it.each(['risingCut', 'risingCutBack'] as const)('a %s goes from low to high', (name) => {
        const read = createReader(name, grip);
        // Two hands on a long shaft stay where they are, and its point does the way.
        const channel = grip === 'pole' ? 'pitch' : 'handY';
        const heights = [-0.35, 0, 0.18].map((at) => read(channel, at));
        expect(heights).toEqual(heights.toSorted((a, b) => a - b));
        expect((heights[2] ?? 0) - (heights[0] ?? 0)).toBeGreaterThan(0.5);
        expect(read('sink', -0.35)).toBeGreaterThan(0.15);
        expect(read('rise', 0.2)).toBeGreaterThan(0);
    });
});
