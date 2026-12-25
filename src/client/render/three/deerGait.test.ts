import { expect, it } from 'vitest';
import { bendBack, getRun, getStrideLength, moveBody, placeHoof } from './deerGait.ts';

const SIZE = 1.28;
const LEGS = [
    { run: 0.5, walk: 0.25 },
    { run: 0.61, walk: 0.75 },
    { run: 0, walk: 0 },
    { run: 0.1, walk: 0.5 },
];

/** Every hoof of one stride at some pace, in many moments, with how far she has come, in world units. */
function goOn(pace: number, sideways = 0) {
    const run = getRun(pace);
    const length = getStrideLength(run, sideways);
    return Array.from({ length: 400 }, (_, index) => {
        const stride = index / 400;
        const hooves = LEGS.map((lands, leg) => ({
            ...placeHoof(
                stride,
                lands,
                { run, order: run, length, size: SIZE, isHind: leg > 1 },
                { along: 0, lift: 0, swing: undefined },
            ),
        }));
        return { stride, came: stride * length, hooves };
    });
}

it.each([
    ['walk', 0.2, 0],
    ['run', 1, 0],
    ['run aside', 1, 1],
    ['trot in between', 0.55, 0.5],
])('never slides on a hoof that is on the ground, at a %s', (_, pace, sideways) => {
    const moments = goOn(pace, sideways);
    let still = 0;
    for (const [index, { came, hooves }] of moments.entries()) {
        const before = moments[index - 1];
        if (!before) continue;
        for (const [leg, { along, lift }] of hooves.entries()) {
            const last = before.hooves[leg];
            expect(lift).toBeGreaterThanOrEqual(0);
            if (!last || lift > 0 || last.lift > 0) continue;
            expect(came + along * SIZE).toBeCloseTo(before.came + last.along * SIZE, 6);
            still++;
        }
    }
    expect(still).toBeGreaterThan(100);
});

it('is off the ground twice in every stride of a run, and never at a walk', () => {
    const countFlights = (pace: number) => {
        const isUp = goOn(pace).map(({ hooves }) => hooves.every(({ lift }) => lift > 0));
        return isUp.filter((up, index) => up && !isUp.at(index - 1)).length;
    };
    expect(countFlights(1)).toBe(2);
    expect(countFlights(0.2)).toBe(0);
});

it('swings without a jerk as a hoof lands and leaves', () => {
    const moments = goOn(1);
    for (const [index, { hooves }] of moments.entries())
        for (const [leg, { along }] of hooves.entries())
            expect(Math.abs(along - (moments.at(index - 1)?.hooves[leg]?.along ?? 0))).toBeLessThan(
                0.02,
            );
});

it('bends her back behind her shoulders only, and hardly shortens it', () => {
    const { bend } = moveBody(0.97, 1, 1);
    const [front, rump] = [
        { x: 0.1, y: 1.3 },
        { x: -0.9, y: 1.12 },
    ];
    bendBack(front, bend);
    expect(front).toEqual({ x: 0.1, y: 1.3 });
    bendBack(rump, bend);
    expect(rump.y).toBeLessThan(1.08);
    expect(Math.hypot(rump.x + 0.3, rump.y - 1.12)).toBeCloseTo(0.6, 1);
});
