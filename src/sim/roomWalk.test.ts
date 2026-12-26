import { describe, expect, it } from 'vitest';
import {
    chooseFrom,
    drawBox,
    hub,
    rollRoomSet,
    roomSets,
    twoDoors,
} from '../../tests/support/roomSets.ts';
import { createRng } from './rng.ts';
import type { RoomPlan } from './roomPlan.ts';
import { getRoom, parseRoom } from './roomPlan.ts';
import { rollRoom } from './rolledRooms.ts';
import { getFootprint, isSharing, ROLLED_FOOTPRINT } from './roomPlaces.ts';
import type { RoomChoice, WalkOptions } from './roomWalk.ts';
import { listFitWarnings, listMissingRooms, walkRooms } from './roomWalk.ts';

const seeds = Array.from({ length: 150 }, (_, seed) => seed);
const options = { path: 10, branches: 6, room: [6, 9], end: 11 } as const;
const walk = (seed: number, rooms: readonly RoomChoice[], more: Partial<WalkOptions> = {}) =>
    walkRooms(createRng(seed), { ...options, rooms, ...more });

/** What always holds, whatever rooms there are. */
function checkWalk({ rooms, links }: ReturnType<typeof walk>, branches: number = options.branches) {
    const { path } = options;
    const roles = rooms.map(({ role }) => role);
    expect(roles).toEqual([
        'start',
        ...Array.from({ length: path - 2 }, () => 'path'),
        'end',
        ...Array.from({ length: branches }, () => 'branch'),
    ]);
    const sharing = rooms.filter((one, index) =>
        rooms.slice(index + 1).some((other) => isSharing(one, other)),
    );
    expect(sharing).toEqual([]);
    // One to each room, in order, before all that lie beside another.
    const firsts = links.slice(0, rooms.length - 1);
    expect(firsts.map(({ b }) => b)).toEqual(rooms.slice(1));
    for (const [index, { role, a, b }] of firsts.entries())
        if (role === 'path') expect(a).toBe(rooms[index]);
        else expect([a.role, b.role]).toEqual(['path', 'branch']);
    const used = links.flatMap(({ a, b, doorA, doorB }) =>
        (
            [
                [a, doorA],
                [b, doorB],
            ] as const
        ).map(([room, { column, row }]) => `${rooms.indexOf(room)}: ${column},${row}`),
    );
    expect(new Set(used).size).toBe(used.length);
    for (const { role, doorA, doorB } of links) {
        const wrong = role === 'path' ? 'side' : 'main';
        expect([doorA.mark, doorB.mark]).not.toContain(wrong);
        if (role === 'path') expect(doorA.side).not.toBe('left');
    }
}

describe('the places that a room takes', () => {
    it.each<[string, RoomPlan, [number, number], number[]]>([
        ['one with a door on each side', drawBox([6, 6], { top: [1], left: [2] }), [1, 1], [0, 0]],
        ['a hub, with its doors apart', hub, [1, 2], [0, 0, 1, 1, 0]],
        [
            'a long one, whose single door is at the closest',
            drawBox([18, 5], { top: [1, 9], bottom: [15] }),
            [2, 1],
            [0, 1, 1],
        ],
        [
            'one with two doors of three at one end',
            drawBox([14, 5], { top: [1, 5, 9], bottom: [0, 4] }),
            [3, 1],
            [0, 1, 2, 0, 1],
        ],
    ])('are as many as its doors need: %s', (_, plan, [columns, rows], places) => {
        const footprint = getFootprint(getRoom(plan));
        expect(footprint).toMatchObject({ columns, rows });
        expect(footprint.doors.map(({ at }) => at)).toEqual(places);
    });
});

it.each(['box', 'round', 'hall'] as const)(
    'is known of a rolled %s before it is rolled',
    (shape) => {
        for (const seed of seeds)
            for (const role of ['start', 'path', 'branch', 'end'] as const)
                expect(getFootprint(rollRoom(createRng(seed), shape, role, options))).toEqual(
                    ROLLED_FOOTPRINT,
                );
    },
);

describe('rooms that lead to each other', () => {
    it.each(Object.entries(roomSets))('always work out, also with %s', (_, rooms) => {
        for (const room of rooms)
            if ('drawn' in room) expect(parseRoom(room.drawn).problems).toEqual([]);
        expect(listMissingRooms(rooms)).toEqual([]);
        for (const seed of seeds) checkWalk(walk(seed, rooms));
        // As many side rooms as there is always space for.
        for (const seed of seeds.slice(0, 40)) checkWalk(walk(seed, rooms, { branches: 8 }), 8);
    });

    it('always work out with any rooms that lack nothing', () => {
        let count = 0;
        for (let seed = 0; count < 100; seed++) {
            const rooms = rollRoomSet(createRng(seed));
            if (listMissingRooms(rooms).length > 0) continue;
            count++;
            for (const one of [1, 2]) checkWalk(walk(one, rooms));
        }
    });

    it('go through both of two doors side by side, or to a room of its own from each', () => {
        const rooms = chooseFrom(hub, twoDoors, drawBox([5, 5], { top: [2] }, { sign: '$' }));
        let both = 0;
        let apart = 0;
        for (const seed of seeds) {
            const { links } = walk(seed, rooms);
            for (const { a, doorA } of links) {
                const beside = links.filter(
                    (other) => other.a === a && other.doorA.side === doorA.side,
                );
                if (beside.length < 2) continue;
                const [one, other] = beside;
                if (one?.b !== other?.b) {
                    apart++;
                    continue;
                }
                both++;
                // As far apart at both ends, and for the same path.
                expect(one?.role).toBe(other?.role);
                const measure = (door?: { column: number; row: number }) =>
                    door ? door.column + door.row : NaN;
                expect(measure(other?.doorA) - measure(one?.doorA)).toBe(
                    measure(other?.doorB) - measure(one?.doorB),
                );
            }
        }
        expect(both).toBeGreaterThan(20);
        expect(apart).toBeGreaterThan(20);
    });

    it('have more side rooms where there are more doors', () => {
        const plain = drawBox([8, 8], { left: [3], right: [3], top: [3] });
        const many = drawBox([14, 8], { left: [3], right: [3], top: [2, 10], bottom: [2, 10] });
        const rooms = chooseFrom(plain, many, drawBox([5, 5], { top: [2] }, { sign: '$' }));
        const count = (plan: RoomPlan) => {
            const all = seeds.map((seed) => walk(seed, rooms, { branches: 4 }));
            const own = all.flatMap((one) => one.rooms.filter(({ from }) => from === plan));
            const branches = all.flatMap(({ links }) =>
                links.filter(({ role, a }) => role === 'branch' && a.from === plan),
            );
            return branches.length / own.length;
        };
        expect(count(many)).toBeGreaterThan(count(plain) * 2);
    });

    it('are the same for the same seed', () => {
        const rooms = roomSets['many marks'] ?? [];
        expect(walk(7, rooms)).toEqual(walk(7, rooms));
        expect(walk(8, rooms)).not.toEqual(walk(7, rooms));
    });

    it('say what is missing rather than leave something out', () => {
        const lone = chooseFrom(drawBox([5, 5], { left: [1] }, { turns: 'fixed' }));
        expect(() => walk(1, lone)).toThrow(/Missing: A room on the way/);
    });
});

describe('the rooms that a place lacks', () => {
    const through = drawBox([6, 6], { left: [2], right: [2], top: [2] });
    const chest = drawBox([5, 5], { top: [1] }, { sign: '$' });

    it('are none when it can roll some, or has one of each kind', () => {
        expect(listMissingRooms([{ rolled: 'box', weight: 1 }])).toEqual([]);
        expect(listMissingRooms(chooseFrom(through, chest))).toEqual([]);
    });

    it.each<[string, readonly RoomPlan[], string[]]>([
        [
            'only a quiet room',
            [chest, drawBox([6, 6], { left: [2], right: [2], top: [2] }, { sign: 'quiet' })],
            ['on the way'],
        ],
        ['no way straight on', [drawBox([6, 6], { left: [2], top: [2] }), chest], ['on the way']],
        [
            'no door for side paths',
            [drawBox([6, 6], { left: [2], right: [2], top: [[2, 'main']] }), chest],
            ['on the way'],
        ],
        ['no side room', [through], ['chest']],
        [
            'a side room only for the main path',
            [through, drawBox([5, 5], { top: [[1, 'main']] }, { sign: '$' })],
            ['chest'],
        ],
        [
            'a side room with too many doors',
            [through, drawBox([8, 5], { top: [1, 5] }, { sign: '$' })],
            ['chest'],
        ],
        [
            'an arrival and a boss behind doors for side paths',
            [
                through,
                chest,
                ...(['@', '*'] as const).map((sign) =>
                    drawBox([5, 5], { left: [[1, 'side']], right: [[1, 'side']] }, { sign }),
                ),
            ],
            ['arrive', 'boss'],
        ],
    ])('are named, such as with %s', (_, plans, missing) => {
        const rooms = chooseFrom(...plans);
        expect(listMissingRooms(rooms)).toEqual(
            missing.map((text) => expect.stringContaining(text) as string),
        );
    });
});

describe('what makes a room come up less than it could', () => {
    it.each<[string, RoomPlan, string[]]>([
        ['nothing', drawBox([6, 6], { left: [2], top: [2] }), []],
        ['nothing, for a dead end with a chest', drawBox([6, 6], { left: [2] }, { sign: '$' }), []],
        [
            'one door for the main path',
            drawBox([6, 6], { left: [[2, 'main']], top: [[2, 'side']] }),
            ['one door to come in and another'],
        ],
        [
            'doors that only lead back',
            drawBox([6, 9], { left: [1, 5] }, { turns: 'fixed' }),
            ['never goes to the left'],
        ],
        ['nothing, if that can be turned', drawBox([6, 9], { left: [1, 5] }), []],
        [
            'a chest that no side path leads to',
            drawBox([6, 6], { left: [[2, 'main']], top: [[2, 'main']] }, { sign: '$' }),
            ['chest'],
        ],
        [
            'a boss that can’t be reached',
            drawBox([6, 6], { right: [2] }, { sign: '*', turns: 'fixed' }),
            ['never comes up'],
        ],
        [
            'an arrival with a side path',
            drawBox([6, 6], { right: [2], left: [[2, 'side']] }, { sign: '@' }),
            ['side paths never open'],
        ],
    ])('is said: %s', (_, plan, said) => {
        expect(listFitWarnings(plan)).toEqual(
            said.map((text) => expect.stringContaining(text) as string),
        );
    });
});
