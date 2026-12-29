import { expect, it } from 'vitest';
import type { Place, Tread } from './motionNumbers.ts';
import {
    getOwn,
    getSpeeds,
    measurePart,
    measurePhases,
    measureTreads,
    NEAR_GROUND,
} from './motionNumbers.ts';

const STEP = 0.01;

/** Something that goes along x this fast in each frame, in metres a second. */
function track(speeds: readonly number[]): Place[] {
    let x = 0;
    return speeds.map((speed): Place => [(x += speed * STEP), 1, 0]);
}
const during = (frames: number, speed: number) => Array.from({ length: frames }, () => speed);

it('knows how fast something is, and when it starts and settles', () => {
    const path = track([
        ...[...during(20, 0), ...during(5, 4), 6, ...during(4, 4)],
        ...[...during(20, 1), ...during(30, 0)],
    ]);
    const { top, topAt, starts, settles } = measurePart(path, STEP, -0.25);
    expect(top).toBeCloseTo(6);
    expect(topAt).toBeCloseTo(0);
    expect(starts).toBeCloseTo(-0.05);
    expect(settles).toBeCloseTo(0.24);
});

it('has nothing to say about when something starts that never moves', () => {
    expect(measurePart(track(during(20, 0)), STEP)).toMatchObject({
        ...{ top: 0, starts: undefined, settles: undefined },
    });
    expect(getSpeeds([], STEP)).toEqual([]);
});

it('takes away where the body goes', () => {
    const body = track(during(10, 7));
    expect(getOwn(body, body).every(([x]) => x === 0)).toBe(true);
});

it('splits a move into a wind-up, a hold, a strike and a recovery', () => {
    const path = track([
        ...during(10, 0),
        ...during(20, 3),
        ...during(8, 0),
        // The hit is in the middle of this.
        ...during(10, 20),
        ...during(30, 3),
        ...during(10, 0),
    ]);
    const phases = measurePhases(path, STEP, -0.43);
    expect(phases?.windup).toBeCloseTo(0.2, 1);
    expect(phases?.hold).toBeCloseTo(0.08, 1);
    expect(phases?.strike).toBeCloseTo(0.1, 1);
    expect(phases?.recovery).toBeCloseTo(0.3, 1);
    expect(phases?.after).toBeCloseTo(1, 0);
});

const tread = (low: number, speed: number, before = low): Tread => ({
    ...{ low, before, slid: speed * STEP },
});

it('tells a foot that stands from one that skates', () => {
    const swing = during(10, 0).map(() => tread(0.2, 9));
    const standing = measureTreads([...swing, ...during(10, 0).map(() => tread(0, 0))], STEP);
    expect(standing).toMatchObject({ stands: 0.5, usual: 0, worst: 0, slides: 0, deep: 0 });
    const skating = measureTreads([...swing, ...during(10, 0).map(() => tread(-0.03, 2))], STEP);
    expect(skating.usual).toBeCloseTo(2);
    expect(skating.slides).toBe(1);
    expect(skating.deep).toBeCloseTo(0.03);
});

it('counts a foot that is about to land as close to the ground, and not as standing', () => {
    const landing = measureTreads([tread(0, 3, NEAR_GROUND), tread(0, 0)], STEP);
    expect(landing).toMatchObject({ stands: 0.5, usual: 0, slides: 0.5 });
});
