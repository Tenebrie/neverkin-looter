import { describe, expect, it } from 'vitest';
import {
    chooseFrom,
    drawBox,
    hub,
    rollRoomSet,
    roomSets,
    twoDoors,
} from '../../tests/support/roomSets.ts';
import type { Dungeon, DungeonOptions, DungeonPlan, DungeonRoom } from './dungeon.ts';
import {
    carveDungeon,
    carveRoom,
    hasStraightWay,
    isGround,
    isOpen,
    LONGEST_PASSAGE,
    measureStraight,
} from './dungeon.ts';
import { createRng } from './rng.ts';
import type { RoomPlan } from './roomPlan.ts';
import type { RoomChoice } from './roomWalk.ts';
import { listMissingRooms } from './roomWalk.ts';
import type { Vec2 } from './world.ts';

/** Of very different sizes, and with doors that aren't in the middle. */
const hook: RoomPlan = {
    turns: 'any',
    pieces: { C: { prop: 'crate', fills: 'block', turn: 1 } },
    plan: [
        '#++#######',
        '#..#######',
        '#.1#######',
        '+..#######',
        '+........#',
        '#.2.CC.$.#',
        '#...CC.3.#',
        '#########'.padEnd(10, '#'),
    ],
};
const pier: RoomPlan = {
    turns: 'any',
    plan: [
        '#####++#################',
        '#c....................c#',
        '+..1.......o.....2.....+',
        '+................3.....+',
        '#################++#####',
    ],
};
const nook: RoomPlan = { turns: 'mirrored', plan: ['#++#', '+.c#', '+..#', '####'] };
const rooms: readonly RoomChoice[] = [
    { drawn: hook, weight: 2 },
    { drawn: pier, weight: 2 },
    { drawn: nook, weight: 2 },
    { rolled: 'box', weight: 1 },
    { rolled: 'round', weight: 1 },
];
const options: DungeonOptions = {
    ...{ cell: 2, path: 10, branches: 4, room: [6, 9], end: 11 },
    ...{ rooms, loops: 2 },
};
const seeds = Array.from({ length: 300 }, (_, seed) => seed);

const cellAt = ({ origin, cell }: Dungeon, { x, y }: Vec2) =>
    [Math.floor((x - origin.x) / cell), Math.floor((y - origin.y) / cell)] as const;

/** All cells that can be reached from a place, without those in `shut`. */
function flood(dungeon: Dungeon, from: Vec2, shut: ReadonlySet<string> = new Set()): Set<string> {
    const reached = new Set<string>();
    const edge = [cellAt(dungeon, from)];
    for (let next = edge.pop(); next; next = edge.pop()) {
        const [x, y] = next;
        const key = `${x},${y}`;
        if (reached.has(key) || shut.has(key) || dungeon.rows[y]?.[x] !== '.') continue;
        reached.add(key);
        edge.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return reached;
}

/** The cells of a room with its outer walls, as the first and the one past the last. */
function getBounds(dungeon: Dungeon, { center, width, height }: DungeonRoom) {
    const [left, top] = cellAt(dungeon, { x: center.x - width / 2, y: center.y - height / 2 });
    const { cell } = dungeon;
    return {
        ...{ left: left - 1, top: top - 1 },
        ...{ right: left + width / cell + 1, bottom: top + height / cell + 1 },
    };
}

const carve = (some: readonly RoomChoice[], seed: number) =>
    carveDungeon(createRng(seed), { ...options, rooms: some });
/** One of each of many sets of rooms that nobody chose. */
const carveRandom = (count: number) => {
    const carved: DungeonPlan[] = [];
    for (let seed = 0; carved.length < count; seed++) {
        const some = rollRoomSet(createRng(seed));
        if (listMissingRooms(some).length === 0) carved.push(carve(some, seed));
    }
    return carved;
};

describe.each<[string, () => DungeonPlan[]]>([
    ['usual rooms', () => seeds.map((seed) => carve(rooms, seed))],
    ...Object.entries(roomSets).map(([name, some]): [string, () => DungeonPlan[]] => [
        name,
        () => seeds.slice(0, 100).map((seed) => carve(some, seed)),
    ]),
    ['any rooms that lack nothing', () => carveRandom(100)],
])('a dungeon of %s', (_, carveAll) => {
    const plans = carveAll();

    it('can be reached completely, and nothing leads out', () => {
        for (const { dungeon } of plans) {
            const { rows, entrance } = dungeon;
            expect(flood(dungeon, entrance).size).toBe(rows.join('').split('.').length - 1);
            const edge = [rows[0], rows.at(-1), ...rows.map((row) => `${row[0]}${row.at(-1)}`)];
            expect(edge.join('')).toMatch(/^#+$/);
        }
    });

    it('has rooms that never overlap', () => {
        for (const { dungeon, rooms: placed } of plans) {
            const all = placed.map((room) => getBounds(dungeon, room));
            for (const [index, a] of all.entries())
                for (const b of all.slice(index + 1)) {
                    const isApart =
                        a.right <= b.left ||
                        b.right <= a.left ||
                        a.bottom <= b.top ||
                        b.bottom <= a.top;
                    expect(isApart).toBe(true);
                }
        }
    });

    it('opens only the doors that a passage needs, all of them two cells wide', () => {
        for (const { dungeon, rooms: placed, passages } of plans) {
            let openings = 0;
            for (const room of placed) {
                const { left, top, right, bottom } = getBounds(dungeon, room);
                const at = (x: number, y: number) => (isGround(dungeon.rows[y]?.[x]) ? '.' : '#');
                const columns = Array.from({ length: right - left }, (_, i) => left + i);
                const lines = Array.from({ length: bottom - top }, (_, i) => top + i);
                for (const edge of [
                    columns.map((x) => at(x, top)),
                    columns.map((x) => at(x, bottom - 1)),
                    lines.map((y) => at(left, y)),
                    lines.map((y) => at(right - 1, y)),
                ])
                    for (const gap of edge.join('').split(/#+/).filter(Boolean)) {
                        expect(gap).toBe('..');
                        openings++;
                    }
            }
            expect(openings).toBe(passages.length * 2);
        }
    });

    it('has passages of open floor from where they say they begin', () => {
        for (const { dungeon, passages } of plans)
            for (const { mouth, direction, points } of passages) {
                expect(points.length).toBeGreaterThan(0);
                for (const [index, point] of points.entries()) {
                    expect(isOpen(dungeon, point)).toBe(true);
                    const before = points[index - 1];
                    if (before) expect(Math.hypot(point.x - before.x, point.y - before.y)).toBe(2);
                }
                // Both cells of the doorway, and right behind it.
                for (const side of [-1, 1])
                    for (const along of [-1, 1, 3]) {
                        const x = mouth.x + direction.x * along - direction.y * side;
                        const y = mouth.y + direction.y * along + direction.x * side;
                        expect(isOpen(dungeon, { x, y })).toBe(true);
                    }
            }
    });

    it('has a wall between any two passages, and between those and every room', () => {
        for (const { dungeon, rooms: placed, passages } of plans) {
            const owners = new Map<string, number>();
            const wrong: string[] = [];
            for (const [index, { points }] of passages.entries())
                for (const { x, y } of points)
                    for (const [side, along] of [
                        [-1, -1],
                        [1, -1],
                        [-1, 1],
                        [1, 1],
                    ] as const) {
                        const key = cellAt(dungeon, { x: x + side, y: y + along }).join();
                        if ((owners.get(key) ?? index) !== index) wrong.push(key);
                        owners.set(key, index);
                    }
            const all = placed.map((room) => getBounds(dungeon, room));
            for (const [key, owner] of owners) {
                const [x = 0, y = 0] = key.split(',').map(Number);
                for (const right of [-1, 0, 1])
                    for (const down of [-1, 0, 1])
                        if ((owners.get(`${x + right},${y + down}`) ?? owner) !== owner)
                            wrong.push(key);
                const isInRoom = all.some(
                    ({ left, top, right, bottom }) =>
                        x >= left && x < right && y >= top && y < bottom,
                );
                if (isInRoom) wrong.push(key);
            }
            expect(wrong).toEqual([]);
        }
    });

    it('has a place for everyone who arrives and for the boss, and a chest in every side room', () => {
        for (const { rooms: placed, passages, dungeon } of plans) {
            const count = (role: DungeonRoom['role']) =>
                placed.filter((room) => room.role === role).length;
            expect([count('start'), count('path'), count('branch'), count('end')]).toEqual([
                ...[1, 8, 4, 1],
            ]);
            for (const { role, purpose } of placed)
                if (role !== 'path') expect(purpose && isOpen(dungeon, purpose)).toBe(true);
            expect(passages.length).toBeGreaterThanOrEqual(placed.length - 1);
        }
    });
});

describe('a dungeon of drawn rooms', () => {
    const plans = seeds.map((seed) => carve(rooms, seed));

    it('has loops that skip one to three rooms, and never the boss', () => {
        const counts = new Set<number>();
        for (const { dungeon, rooms: placed, passages } of plans) {
            const loops = passages.filter(({ role }) => role === 'loop');
            counts.add(loops.length);
            const path = placed.filter(({ role }) => role !== 'branch');
            const isIn = (room: DungeonRoom, { x, y }: Vec2) =>
                Math.abs(x - room.center.x) <= room.width / 2 + 5 &&
                Math.abs(y - room.center.y) <= room.height / 2 + 5;
            for (const { points } of loops) {
                const [first, last] = [points[0], points.at(-1)];
                if (!first || !last) throw new Error('No way');
                const from = path.findIndex((room) => isIn(room, first));
                const to = path.findIndex((room) => isIn(room, last));
                expect([2, 3, 4]).toContain(to - from);
                expect(path[to]?.role).toBe('path');
            }
            // With the only door of the boss shut, nobody gets there.
            const end = path.at(-1);
            const way = passages.filter(({ role }) => role === 'path').at(-1);
            if (!end?.purpose || !way) throw new Error('No boss');
            const shut = new Set<string>();
            for (const point of way.points)
                for (const x of [-1, 1])
                    for (const y of [-1, 1])
                        shut.add(cellAt(dungeon, { x: point.x + x, y: point.y + y }).join());
            const reached = flood(dungeon, dungeon.entrance, shut);
            expect(reached.has(cellAt(dungeon, end.purpose).join())).toBe(false);
        }
        expect(counts).toEqual(new Set([0, 1, 2]));
    });

    it('has every drawing, mostly turned, and at most two rooms without a fight', () => {
        const seen = new Map<unknown, number>();
        const shapes = new Set<string>();
        for (const { rooms: placed } of plans) {
            for (const { from, role, width, height } of placed) {
                seen.set(from, (seen.get(from) ?? 0) + 1);
                if (from === hook) shapes.add(`${width},${height}`);
                if (role === 'branch') expect([hook, 'box', 'round']).toContain(from);
            }
            expect(placed.filter(({ from }) => from === nook).length).toBeLessThanOrEqual(2);
        }
        for (const from of [hook, pier, nook, 'box', 'round'])
            expect(seen.get(from)).toBeGreaterThan(seeds.length / 10);
        expect(shapes.size).toBe(2);
    });

    it('has places for groups and chests in the open, and what is large where it is drawn', () => {
        for (const { dungeon, rooms: placed } of plans)
            for (const { role, from, groups, purpose, props } of placed) {
                for (const spot of groups) expect(isOpen(dungeon, spot)).toBe(true);
                if (role !== 'path') expect(purpose && isOpen(dungeon, purpose)).toBe(true);
                else expect(purpose).toBeUndefined();
                if (from !== hook) continue;
                expect(props).toHaveLength(1);
                for (const { kind, position } of props) {
                    expect(kind).toBe('crate');
                    for (const x of [-1, 1])
                        for (const y of [-1, 1]) {
                            const [column, row] = cellAt(dungeon, {
                                x: position.x + x,
                                y: position.y + y,
                            });
                            expect(dungeon.rows[row]?.[column]).toBe('x');
                        }
                }
            }
    });

    it('is the same for the same seed', () => {
        expect(carveDungeon(createRng(7), options)).toEqual(plans[7]);
        expect(plans[8]).not.toEqual(plans[7]);
    });
});

// Sets of rooms that nobody chose may have none that ever come close enough.
it.each(Object.entries({ usual: rooms, ...roomSets }))(
    'has no passage that one walks along for long: %s',
    (_, some) => {
        for (const seed of seeds.slice(0, 100)) {
            const { dungeon, passages } = carve(some, seed);
            for (const { role, points } of passages) {
                const way = points.map((point) => {
                    const [column, row] = cellAt(dungeon, point);
                    return { column, row };
                });
                expect(measureStraight(way)).toBeLessThanOrEqual(LONGEST_PASSAGE);
                if (role !== 'loop') expect(way.length).toBeLessThanOrEqual(LONGEST_PASSAGE);
            }
        }
    },
);

describe('drawings for the first and last room', () => {
    const hall = (sign: string): RoomPlan => ({
        turns: 'fixed',
        plan: ['######', `+.${sign}..+`, '+....+', '######'],
    });
    const [arrival, arena] = [hall('@'), hall('*')];

    it('are used there and nowhere else, however few doors they have', () => {
        const drawn = [arrival, arena].map((one) => ({ drawn: one, weight: 1 }));
        for (const seed of seeds.slice(0, 60)) {
            const { rooms: placed, dungeon } = carveDungeon(createRng(seed), {
                ...options,
                rooms: [...rooms, ...drawn],
            });
            expect(placed.filter(({ from }) => from === arrival)).toEqual([placed[0]]);
            expect(placed[0]?.purpose).toEqual(dungeon.entrance);
            const ends = placed.filter(({ from }) => from === arena);
            expect(ends.map(({ role }) => role)).toEqual(['end']);
        }
    });
});

describe('doors with marks, and doors side by side', () => {
    /** The sign of the door that a passage begins or ends at, in a room that isn't turned. */
    const getSigns = ({ dungeon, rooms: placed }: DungeonPlan, spot: Vec2): string[] =>
        placed.flatMap((room) => {
            if (typeof room.from === 'string') return [];
            const { left, top } = getBounds(dungeon, room);
            const [x, y] = cellAt(dungeon, spot);
            // The passage may begin a cell away from the door.
            return [
                [0, 0],
                [1, 0],
                [-1, 0],
                [-2, 0],
                [0, 1],
                [0, -1],
                [0, -2],
            ].flatMap(([right = 0, down = 0]) => {
                const { plan } = room.from as RoomPlan;
                return plan[y + down - top]?.[x + right - left]?.match(/[-+=]/)?.[0] ?? [];
            });
        });

    it('have loops for the main path only', () => {
        const some = chooseFrom(
            drawBox(
                [8, 8],
                { left: [2], right: [2], top: [[2, 'side']], bottom: [[2, 'main']] },
                { turns: 'fixed' },
            ),
            drawBox(
                [8, 8],
                { left: [2], right: [2], top: [[4, 'main']], bottom: [[4, 'side']] },
                { turns: 'fixed' },
            ),
            drawBox([5, 5], { top: [1], bottom: [1] }, { turns: 'fixed', sign: '$' }),
        );
        let count = 0;
        for (const seed of seeds) {
            const plan = carve(some, seed);
            for (const { role, points } of plan.passages)
                for (const end of [points[0], points.at(-1)]) {
                    const signs = end ? getSigns(plan, end) : [];
                    if (role === 'loop') count += signs.length;
                    if (role !== 'branch') expect(signs).not.toContain('-');
                    else expect(signs).not.toContain('=');
                }
        }
        expect(count).toBeGreaterThan(20);
    });

    it('are joined by straight passages where two rooms have the same two', () => {
        const some = chooseFrom(hub, twoDoors, drawBox([5, 5], { top: [2] }, { sign: '$' }));
        let pairs = 0;
        for (const seed of seeds.slice(0, 100)) {
            const { passages, rooms: placed } = carve(some, seed);
            const extra = passages.filter(({ role }) => role !== 'loop').slice(placed.length - 1);
            for (const { role, mouth, direction, points } of extra) {
                const beside = passages.find(
                    (other) =>
                        other.role === role &&
                        other.direction.x === direction.x &&
                        other.direction.y === direction.y &&
                        // Four cells of two metres.
                        Math.hypot(other.mouth.x - mouth.x, other.mouth.y - mouth.y) === 8,
                );
                expect(beside).toBeDefined();
                const [first, last] = [points[0], points.at(-1)];
                const isStraight = first?.x === last?.x || first?.y === last?.y;
                if (isStraight) pairs++;
            }
        }
        expect(pairs).toBeGreaterThan(20);
    });
});

describe('a straight way', () => {
    const dungeon: Dungeon = {
        origin: { x: 0, y: 0 },
        cell: 2,
        rows: ['######', '#....#', '#.#o.#', '#.x..#', '######'],
        entrance: { x: 3, y: 3 },
    };
    it.each([
        ['along open floor', { x: 3, y: 3 }, { x: 9, y: 3 }, 0.5, true],
        ['to where one is', { x: 3, y: 3 }, { x: 3, y: 3 }, 0.5, true],
        ['through a wall', { x: 3, y: 5 }, { x: 9, y: 5 }, 0.5, false],
        ['around a corner', { x: 3, y: 5 }, { x: 5, y: 3 }, 0.5, false],
        ['through a pillar', { x: 7, y: 3 }, { x: 7, y: 7 }, 0.5, false],
        ['through something large', { x: 3, y: 7 }, { x: 7, y: 7 }, 0.5, false],
        ['too narrow for its size', { x: 3, y: 3.2 }, { x: 9, y: 3.2 }, 1, false],
    ])('is there or not: %s', (_, from, to, radius, isThere) => {
        expect(hasStraightWay(dungeon, from, to, radius)).toBe(isThere);
    });
});

describe('a dungeon of one room', () => {
    const at = { column: 4, row: 6 };
    const space = { cell: 2, space: 30 };

    it('has its doors shut, and begins inside the first', () => {
        const plan = carveRoom(nook, at, space);
        const { dungeon, passages } = plan ?? {};
        expect(passages).toEqual([]);
        expect(dungeon?.rows.join('').match(/\./g)).toHaveLength(4);
        expect(dungeon && isOpen(dungeon, dungeon.entrance)).toBe(true);
    });

    it('stays where it is in the world as more is drawn', () => {
        const more = [...nook.plan, '#..#'].map((line) => `${line}.#`);
        const [one, two] = [nook, { ...nook, plan: more }].map((plan) =>
            carveRoom(plan, at, space),
        );
        const size = ({ rows }: Dungeon) => [rows.length, rows[0]?.length];
        expect(two && size(two.dungeon)).toEqual(one && size(one.dungeon));
        for (const [row, line] of (one?.dungeon.rows ?? []).entries())
            for (const [column, value] of [...line].entries())
                if (value === '.') expect(two?.dungeon.rows[row]?.[column]).toBe('.');
    });

    it('leaves out what is drawn wrong, and is nothing without floor', () => {
        const lone = carveRoom({ turns: 'any', plan: ['####', '#..?', '#+##'] }, at, space);
        expect(lone && isOpen(lone.dungeon, lone.dungeon.entrance)).toBe(true);
        expect(carveRoom({ turns: 'any', plan: [] }, at, space)).toBeUndefined();
        expect(carveRoom({ turns: 'any', plan: ['###'] }, at, space)).toBeUndefined();
    });
});
