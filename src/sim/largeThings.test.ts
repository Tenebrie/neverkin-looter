import { describe, expect, it } from 'vitest';
import type { Content } from './content.ts';
import type { Prop } from './entities.ts';
import { createGround } from './ground.ts';
import type { Vec2 } from './world.ts';

// Something large takes up whole cells of a dungeon, here four of them in the middle.

const content: Content = {
    room: { width: 10, height: 10 },
    actors: {},
    skills: {},
    props: {
        crates: {},
        boat: { solid: { width: 3.6, depth: 1.6 } },
        sign: { solid: { width: 3.9, depth: 3.9 }, isTall: true },
    },
};
const ROWS = ['########', '#......#', '#..xx..#', '#..xx..#', '#......#', '########'];
const RADIUS = 0.3;
const at = (x: number, y: number): Vec2 => ({ x: 1000 + x, y: 1000 + y });
const middle = at(8, 6);

const place = (kind: string, turn?: Prop['turn']) =>
    createGround(content, {
        rift: {
            dungeon: { origin: at(0, 0), cell: 2, rows: ROWS, entrance: at(3, 3) },
            props: [{ kind, position: middle, ...(turn !== undefined && { turn }) }],
        },
        plainEntities: [],
    });
/** Whether someone who is put there stays there. */
const isFree = (ground: ReturnType<typeof place>, x: number, y: number) => {
    const body = { position: at(x, y), velocity: { x: 0, y: 0 } };
    ground.confine(body, RADIUS);
    return Math.hypot(body.position.x - 1000 - x, body.position.y - 1000 - y) < 1e-6;
};

describe('something large in a room', () => {
    it('is in the way with all of its cells unless it says what of it is solid', () => {
        const ground = place('crates');
        expect(isFree(ground, 8, 4.4)).toBe(false);
        expect(isFree(ground, 8, 3.6)).toBe(true);
    });

    it('is in the way with nothing else if it does, however it is turned', () => {
        for (const [turn, x, y] of [
            [0, 0, 1],
            [Math.PI / 2, 1, 0],
            [Math.PI, 0, 1],
        ] as const) {
            const ground = place('boat', turn);
            for (const side of [-1, 1]) {
                const beside = (away: number) =>
                    isFree(ground, 8 + side * x * away, 6 + side * y * away);
                expect(beside(0.8 + RADIUS + 0.05)).toBe(true);
                expect(beside(0.8 + RADIUS - 0.1)).toBe(false);
            }
        }
    });

    it('leaves no gap that nobody fits in', () => {
        const ground = place('sign');
        const body = { position: at(8, 4.02), velocity: { x: 0, y: 0 } };
        ground.confine(body, 0.01);
        expect(body.position.y).toBeLessThan(1004);
    });

    it('is walked around, also by whoever stands right beside it', () => {
        const ground = place('boat');
        const walker = { position: at(8, 4.8), velocity: { x: 0, y: 0 } };
        const goal = at(8, 9.5);
        for (let step = 0; step < 200; step++) {
            const { x, y } = ground.route(walker.position, goal, RADIUS)?.direction ?? middle;
            walker.position.x += x * 0.1;
            walker.position.y += y * 0.1;
            ground.confine(walker, RADIUS);
        }
        expect(Math.hypot(walker.position.x - goal.x, walker.position.y - goal.y)).toBeLessThan(
            0.3,
        );
    });
});
