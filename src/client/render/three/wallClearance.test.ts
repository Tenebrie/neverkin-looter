import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { distanceToWall } from './floors.ts';
import { findOutline, moveClear } from './wallClearance.ts';

// A room of 10 by 10, from (2, 2) to (12, 12).
const toWall = distanceToWall({
    origin: { x: 0, y: 0 },
    cell: 2,
    rows: ['#######', '#.....#', '#.....#', '#.....#', '#.....#', '#.....#', '#######'],
    entrance: { x: 7, y: 7 },
});
const outline = findOutline(new THREE.BoxGeometry(3, 1, 1));

const getGap = (at: { x: number; y: number }, turn: number) =>
    Math.min(
        ...[-1.5, 1.5].flatMap((x) =>
            [-0.5, 0.5].map((z) =>
                toWall(
                    at.x + x * Math.cos(turn) + z * Math.sin(turn),
                    at.y + z * Math.cos(turn) - x * Math.sin(turn),
                ),
            ),
        ),
    );

it('leaves what is clear of the walls where it is', () => {
    expect(moveClear({ x: 7, y: 7 }, outline, 0.4, toWall)).toEqual({ x: 7, y: 7 });
});

it('moves what reaches into a wall out of it, in any corner and turn, and not far', () => {
    for (const x of [3, 11]) {
        for (const y of [3, 11]) {
            for (const turn of [0, 0.4, -0.4, Math.PI / 2]) {
                const at = moveClear({ x, y }, outline, turn, toWall);
                expect(getGap(at, turn)).toBeGreaterThan(0.29);
                expect(Math.hypot(at.x - x, at.y - y)).toBeLessThan(1.2);
            }
        }
    }
});

it('goes around all shapes of a model', () => {
    const [body, awning] = [new THREE.BoxGeometry(1, 1, 1), new THREE.BoxGeometry(1, 1, 1)];
    awning.translate(3, 0, 0);
    const across = findOutline(body, awning).map(({ x }) => x);
    expect([Math.min(...across), Math.max(...across)]).toEqual([-0.5, 3.5]);
});
