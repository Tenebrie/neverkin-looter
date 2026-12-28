import { expect, it } from 'vitest';
import { createCameraLag } from './cameraLag.ts';

const LAG = 0.2;

/** Where they are and what the camera looks at after each frame, for someone who moves at these speeds for so many seconds. */
function run(legs: readonly (readonly [speed: number, seconds: number])[], frame = 1 / 120) {
    const follow = createCameraLag();
    follow({ x: 0, y: 0 }, frame, LAG);
    let x = 0;
    return legs.flatMap(([speed, seconds]) =>
        Array.from({ length: Math.round(seconds / frame) }, () => {
            x += speed * frame;
            return { x, seen: follow({ x, y: 0 }, frame, LAG).x };
        }),
    );
}

it('stays as far behind whoever runs as it takes, and catches up once they stop', () => {
    const running = run([[7, 3]]).at(-1)!;
    expect(running.x - running.seen).toBeCloseTo(7 * LAG, 2);
    const stopped = run([
        [7, 3],
        [0, 2],
    ]).at(-1)!;
    expect(stopped.seen).toBeCloseTo(stopped.x, 2);
});

it.each([
    ['a dash', 20, 0.2],
    ['a step into a blow', 5, 0.1],
])('takes up speed slowly in %s, and never swings past them', (_, speed, seconds) => {
    const frames = run([
        [speed, seconds],
        [0, 1.5],
    ]);
    const moved = frames.map(({ seen }, index) => seen - (frames[index - 1]?.seen ?? 0));
    expect(moved[0]).toBeLessThan((speed / 120) * 0.1);
    expect(Math.min(...moved)).toBeGreaterThan(-1e-9);
    for (const { x, seen } of frames) expect(seen).toBeLessThanOrEqual(x + 1e-9);
});

it('looks the same at any frame rate', () => {
    const legs = [
        [20, 0.2],
        [0, 0.2],
    ] as const;
    expect(run(legs, 1 / 240).at(-1)!.seen).toBeCloseTo(run(legs, 1 / 60).at(-1)!.seen);
});

it('goes along at once with whoever is suddenly elsewhere, and always without a lag', () => {
    const follow = createCameraLag();
    follow({ x: 0, y: 0 }, 1 / 60, LAG);
    expect(follow({ x: 40, y: 3 }, 1 / 60, LAG)).toEqual({ x: 40, y: 3 });
    expect(follow({ x: 41, y: 3 }, 1 / 60, 0)).toEqual({ x: 41, y: 3 });
});
