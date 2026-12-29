import { expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import type { Actor } from '../../sim/world.ts';
import { createFootfalls } from './footfalls.ts';

const content = { actors: { hero: {} }, skills: {} } as unknown as Content;

/** Moves someone at these speeds for so many ticks each, while a foot comes down every sixth, and says how much quieter each was. */
function walk(...legs: readonly (readonly [speed: number, ticks: number])[]): number[] {
    const footfalls = createFootfalls(content);
    const heard: number[] = [];
    let [x, time] = [0, 0];
    for (const [speed, ticks] of legs)
        for (let tick = 0; tick < ticks; tick++) {
            x += speed / 60;
            time++;
            const actor = { id: 1, kind: 'hero', health: 1, action: null, position: { x, y: 0 } };
            const isDown = time % 6 === 0;
            footfalls.update(actor as unknown as Actor, time, [isDown], (_, softer) =>
                heard.push(softer),
            );
        }
    return heard;
}

it('is as loud as usual for whoever runs, soon after they set off', () => {
    const heard = walk([7, 60]);
    expect(heard.length).toBeGreaterThan(5);
    expect(heard.slice(4).every((softer) => softer === 0)).toBe(true);
});

it('is far quieter in the short step into a blow, however fast that is', () => {
    const step = walk([0, 30], [3, 3], [7, 3], [3, 3], [0, 30]);
    const onTheSpot = walk([0, 60]);
    expect(Math.min(...step)).toBeGreaterThan(5);
    expect(Math.min(...onTheSpot)).toBeGreaterThan(Math.min(...step));
});
