import { describe, expect, it } from 'vitest';
import { chooseFrom, drawBox, hub, rollRoomSet, roomSets } from '../../tests/support/roomSets.ts';
import { getNextFloat, createRng } from './rng.ts';
import type { RoomPlan } from './roomPlan.ts';
import { isSharing } from './roomPlaces.ts';
import type { RoomChoice, RoomRule } from './roomWalk.ts';
import { listMissingRooms, walkRooms } from './roomWalk.ts';

const seeds = Array.from({ length: 150 }, (_, seed) => seed);
const withRule = (drawn: RoomPlan, rule: RoomRule): RoomChoice => ({ drawn, weight: 1, rule });

const wide = { left: [2], right: [2], top: [2], bottom: [2] };
const square = drawBox([10, 10], wide);
const round = drawBox([8, 12], wide);
const long = drawBox([16, 8], { left: [2], right: [2], top: [2, 6], bottom: [2, 10] });
const middle = drawBox([12, 12], { ...wide, left: [6] });
const last = drawBox([8, 6], { left: [1], right: [1] });
const quiet = drawBox([4, 4], { bottom: [1] }, { sign: 'quiet', turns: 'mirrored' });
const chest = drawBox([6, 6], { top: [1], left: [1] }, { sign: '$' });
const ends: RoomChoice[] = [
    ...chooseFrom(
        drawBox([8, 8], { right: [2], top: [2] }, { sign: '@' }),
        drawBox([12, 12], { left: [2], bottom: [2] }, { sign: '*' }),
    ),
    withRule(chest, 'beside'),
];
/** Seven in a row: three that come up once, one always in the middle, one always before the end. */
const inOrder: RoomChoice[] = [
    ...ends,
    ...[square, round, long].map((drawn) => withRule(drawn, 'once')),
    withRule(middle, { at: 3 }),
    withRule(last, { at: 5 }),
    withRule(quiet, 'alwaysBeside'),
];
const options = { path: 7, branches: 4, room: [6, 9], end: 11 } as const;
const walk = (
    seed: number,
    rooms: readonly RoomChoice[],
    more: { path?: number; branches?: number } = {},
) => walkRooms(createRng(seed), { ...options, rooms, ...more }).rooms;

describe('rules for rooms', () => {
    it('put some at their place on the path, and others there once, in any order', () => {
        expect(listMissingRooms(inOrder, options)).toEqual([]);
        const orders = new Set<string>();
        for (const seed of seeds) {
            const rooms = walk(seed, inOrder);
            const path = rooms.filter(({ role }) => role !== 'branch').map(({ from }) => from);
            expect(path).toHaveLength(7);
            expect([path[3], path[5]]).toEqual([middle, last]);
            const others = [path[1], path[2], path[4]];
            expect(new Set(others)).toEqual(new Set([square, round, long]));
            orders.add(others.map((one) => [square, round, long].indexOf(one as RoomPlan)).join());
            for (const [index, one] of rooms.entries())
                for (const other of rooms.slice(index + 1))
                    expect(isSharing(one, other)).toBe(false);
        }
        expect(orders.size).toBe(6);
    });

    it('have one beside the path in every dungeon, once, however few side rooms there are', () => {
        for (const branches of [1, 2, 4])
            for (const seed of seeds) {
                const rooms = walk(seed, inOrder, { branches });
                const beside = rooms.filter(({ role }) => role === 'branch');
                expect(beside.filter(({ from }) => from === quiet)).toHaveLength(1);
                expect(beside.length).toBeLessThanOrEqual(branches);
                expect(rooms.filter(({ from }) => from === quiet)).toHaveLength(1);
            }
    });

    it('never let the walk get stuck, with any rooms that lack nothing', () => {
        let count = 0;
        for (let seed = 0; count < 60 && seed < 5000; seed++) {
            const rng = createRng(seed);
            const rooms = rollRoomSet(rng).map((choice, index): RoomChoice => {
                if (!('drawn' in choice)) return choice;
                const chance = getNextFloat(rng);
                if (index === 0 && chance < 0.6) return { ...choice, rule: { at: 4 } };
                if (index === 1 && chance < 0.6) return { ...choice, rule: 'once' };
                if (index === 4 && chance < 0.6) return { ...choice, rule: 'alwaysBeside' };
                return choice;
            });
            if (!rooms.some((choice) => 'drawn' in choice && choice.rule)) continue;
            if (listMissingRooms(rooms, { path: 10 }).length > 0) continue;
            count++;
            for (const one of [1, 2, 3])
                expect(walk(one, rooms, { path: 10 }).length).toBeGreaterThan(10);
        }
        expect(count).toBe(60);
    });

    it('say what is missing', () => {
        const once = chooseFrom(square, round).map((one) => ({ ...one, rule: 'once' as const }));
        expect(listMissingRooms([...ends, ...once], { path: 7 }).join()).toContain(
            '3 more on the way',
        );
        const deadEnd = withRule(drawBox([6, 6], { top: [2] }), { at: 2 });
        expect(
            listMissingRooms([...ends, ...chooseFrom(hub), deadEnd], { path: 7 }).join(),
        ).toContain('two opposite sides');
        const [set = []] = Object.values(roomSets);
        expect(listMissingRooms(set, { path: 10 })).toEqual([]);
    });
});
