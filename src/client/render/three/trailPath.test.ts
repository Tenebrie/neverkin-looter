import { expect, test } from 'vitest';
import { createTrailPath } from './trailPath.ts';

const LIFE = 0.5;
const SPEED = 10;

/** Lays a straight way at a frame rate, where `getPlace` says how far it is after so many seconds. */
function fly(
    frames: number,
    seconds: number,
    getPlace = (time: number) => time * SPEED,
    path = createTrailPath(LIFE),
) {
    for (let frame = 0; frame <= seconds * frames; frame++) {
        const born = frame / frames;
        const place = getPlace(born);
        path.lay({ at: [place, 1, 0], place, born });
    }
    return path;
}

/** When a spot was laid, as the pieces have it. */
function getBirth(path: ReturnType<typeof createTrailPath>, now: number, place: number) {
    const piece = path
        .getPieces(now)
        .find(({ from, to }) => from.place <= place && place <= to.place);
    if (!piece) return undefined;
    const { from, to } = piece;
    return from.born + ((place - from.place) / (to.place - from.place)) * (to.born - from.born);
}

test.each([30, 60, 240])('a steady flight is one piece at %i frames a second', (frames) => {
    const path = fly(frames, 0.4);
    expect(path.getPieces(0.4)).toHaveLength(1);
    expect(getBirth(path, 0.4, 2)).toBeCloseTo(0.2);
});

test('a spot keeps its birth while the flight goes on and after it has ended', () => {
    const path = fly(60, 0.3);
    expect(getBirth(path, 0.3, 2)).toBeCloseTo(0.2);
    fly(60, 0.6, undefined, path);
    expect(getBirth(path, 0.6, 2)).toBeCloseTo(0.2);
    expect(getBirth(path, 0.69, 2)).toBeCloseTo(0.2);
});

test('spots are forgotten once they are too old, each at its own time', () => {
    const path = fly(60, 0.4);
    expect(path.getPieces(0.7)[0]?.from.place).toBeCloseTo(2);
    expect(path.getPieces(0.7)[0]?.from.born).toBeCloseTo(0.2);
    expect(path.getPieces(0.95)).toEqual([]);
});

test('a flight that slows down takes few pieces, without gaps and with the right births', () => {
    const slowDown = (time: number) =>
        time < 0.1 ? time * SPEED : 1 + 1.4 * (1 - Math.exp(((0.1 - time) * SPEED) / 1.4));
    const path = fly(240, 0.4, slowDown);
    const pieces = path.getPieces(0.4);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.length).toBeLessThan(12);
    for (const [index, piece] of pieces.slice(1).entries())
        expect(piece.from).toEqual(pieces[index]?.to);
    for (const time of [0.05, 0.15, 0.25])
        expect(Math.abs((getBirth(path, 0.4, slowDown(time)) ?? 0) - time)).toBeLessThan(0.01);
});

test('nothing is added while the game is paused', () => {
    const path = fly(60, 0.2);
    const before = path.getPieces(0.2);
    for (let i = 0; i < 20; i++) path.lay({ at: [2, 1, 0], place: 2, born: 0.2 });
    expect(path.getPieces(0.2)).toEqual(before);
});

test('the pieces of a curve go on where the last one was heading', () => {
    const path = createTrailPath(LIFE);
    const turn = (time: number) => time * 4;
    for (let frame = 0; frame <= 24; frame++) {
        const angle = turn(frame / 60);
        const at = [Math.sin(angle) * 2, 1, -Math.cos(angle) * 2] as const;
        path.lay({ at, place: angle * 2, born: frame / 60 });
    }
    const pieces = path.getPieces(0.4);
    expect(pieces.length).toBeGreaterThan(2);
    for (const [index, piece] of pieces.slice(1).entries())
        expect(piece.leaves).toEqual(pieces[index]?.arrives);
    // In between, that is where it really was heading.
    for (const { arrives, to } of pieces.slice(0, -1)) {
        expect(Math.abs(arrives[0] - turn(to.born))).toBeLessThan(0.12);
        expect(arrives[1]).toBeCloseTo(0);
    }
});
