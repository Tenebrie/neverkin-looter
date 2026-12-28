import { expect, it } from 'vitest';
import { createCameraLag } from './cameraLag.ts';

const FRAME = 1 / 120;
const LAG = 0.12;

/** Where the camera is after each frame of someone who moves at these speeds, one for each frame, and where they are. */
function run(speeds: readonly number[]) {
    const follow = createCameraLag();
    follow({ x: 0, y: 0 }, FRAME, LAG);
    let x = 0;
    return speeds.map((speed) => {
        x += speed * FRAME;
        return { x, seen: follow({ x, y: 0 }, FRAME, LAG).x };
    });
}

it('stays right with whoever runs', () => {
    for (const { x, seen } of run(Array<number>(60).fill(7))) expect(seen).toBeCloseTo(x);
});

it('sets off and stops more slowly than a dash, and catches up', () => {
    const [dash, rest] = [Array<number>(24).fill(20), Array<number>(120).fill(0)];
    const seen = run([...dash, ...rest]);
    const steps = seen.map((one, index) => one.seen - (seen[index - 1]?.seen ?? 0));
    expect(steps[0]).toBeLessThan(20 * FRAME * 0.6);
    // Never back, and never faster than the dash.
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThanOrEqual(20 * FRAME + 1e-9);
    expect(seen[24]!.x - seen[24]!.seen).toBeGreaterThan(0.5);
    expect(seen.at(-1)!.seen).toBeCloseTo(seen.at(-1)!.x, 2);
});

it('goes along at once with whoever is suddenly elsewhere', () => {
    const follow = createCameraLag();
    follow({ x: 0, y: 0 }, FRAME, LAG);
    expect(follow({ x: 40, y: 3 }, FRAME, LAG)).toEqual({ x: 40, y: 3 });
});
