import { describe, expect, it } from 'vitest';
import type { RoomPlan } from './roomPlan.ts';
import { getRoom, listTurnings, mirrorRoom, parseRoom, turnRoom } from './roomPlan.ts';

/** Nothing about it is the same after any turn. */
const yard: RoomPlan = {
    turns: 'any',
    pieces: { B: { prop: 'boat', fills: 'block', turn: 0.5 }, C: { prop: 'crate', fills: 'cell' } },
    plan: [
        '###++####',
        '#c......#',
        '#..1..o.#',
        '+.BBB...#',
        '+.BBB.2.#',
        '#...$...#',
        '#.3..CC.#',
        '#....C..#',
        '#########',
    ],
};

const draw = (...plan: string[]): RoomPlan => ({ turns: 'any', plan });
/** What is wrong with a drawing, as `row,column: text`. */
const listProblems = (plan: RoomPlan) =>
    parseRoom(plan).problems.map(({ row, column, text }) => `${row},${column}: ${text}`);

describe('a drawn room', () => {
    it('is read with everything in it', () => {
        const room = getRoom(yard);
        expect(room.columns).toBe(9);
        expect(room.rows).toEqual([
            '#########',
            '#.......#',
            '#.....o.#',
            '#.xxx...#',
            '#.xxx...#',
            '#.......#',
            '#....xx.#',
            '#....x..#',
            '#########',
        ]);
        expect(room.doors).toEqual([
            { side: 'top', mark: 'any', column: 3, row: 0 },
            { side: 'left', mark: 'any', column: 0, row: 3 },
        ]);
        expect(room.groups).toEqual([
            { column: 3, row: 2 },
            { column: 6, row: 4 },
            { column: 2, row: 6 },
        ]);
        expect(room.pillars).toEqual([{ column: 6, row: 2 }]);
        expect(room.clutter).toEqual([{ column: 1, row: 1 }]);
        expect(room.purpose).toEqual({ is: 'chest', column: 4, row: 5 });
    });

    it('has one piece for a whole block, or one for each cell of any shape', () => {
        const boat = { prop: 'boat', turn: 0.5 };
        const crate = { prop: 'crate', columns: 1, rows: 1 };
        const { pieces } = getRoom(yard);
        expect(pieces).toHaveLength(4);
        expect(pieces).toContainEqual({ ...boat, column: 2, row: 3, columns: 3, rows: 2 });
        for (const [column, row] of [
            [5, 6],
            [6, 6],
            [5, 7],
        ])
            expect(pieces).toContainEqual({ ...crate, column, row });
    });

    it('has pieces that are turned differently from those next to them, if it says so', () => {
        const { pieces } = getRoom({
            ...draw('#++#', '#..#', '#CC#', '#CC#', '####'),
            pieces: { C: { prop: 'crate', fills: 'cell', turn: 'mixed', scale: 2 } },
        });
        const turns = pieces.map(({ turn }) => Math.round(Number(turn ?? 0) / (Math.PI / 2)));
        expect(turns).toEqual([1, 3, 0, 2]);
        for (const { scale } of pieces) expect(scale).toBe(2);
    });

    it.each([
        ['@', 'arrival'],
        ['*', 'boss'],
        ['$', 'chest'],
    ])('with %s is for the %s', (sign, is) => {
        const { purpose, groups } = getRoom(draw('#++#', `#.${sign}#`, '####'));
        expect(purpose).toEqual({ is, column: 2, row: 1 });
        expect(groups).toEqual([]);
    });

    it('can have something large on its outer edge', () => {
        const { rows } = getRoom({
            ...draw('#SS#', '#..#', '#++#'),
            pieces: { S: { prop: 'sign', fills: 'block' } },
        });
        expect(rows).toEqual(['#xx#', '#..#', '####']);
    });
});

describe('what is wrong with a drawing', () => {
    it.each<[string, RoomPlan, string[]]>([
        ['nothing', draw('#++#', '#..#', '####'), []],
        ['no rows', draw(), ['1,1: The plan is empty']],
        [
            'unequal rows',
            draw('#++#', '#..', '#####'),
            [
                '2,4: This row has 3 cells, and the first has 4',
                '3,5: This row has 5 cells, and the first has 4',
            ],
        ],
        [
            'unknown symbols',
            draw('#++##', '#...#', '#?.Q#', '#...#', '#####'),
            ['3,2: "?" means nothing', '3,4: Nothing says what Q is'],
        ],
        [
            'floor on the edge',
            draw('#++#', '#...', '####'),
            ['2,4: The outer edge can only be wall, doors or something large'],
        ],
        ['no door', draw('####', '#..#', '####'), ['1,1: The room has no door']],
        [
            'narrow and wide doors',
            draw('#+###', '#...#', '#...#', '#+++#'),
            ['1,2: This door is 1 wide, rather than 2', '4,2: This door is 3 wide, rather than 2'],
        ],
        [
            'a door inside',
            draw('#++##', '#...#', '#++.#', '#####'),
            ['3,2: A door has to be on the outer edge', '3,3: A door has to be on the outer edge'],
        ],
        [
            'doors that no other room could match',
            draw(
                '#++###++##',
                '+........#',
                '+........#',
                '#........+',
                '#........+',
                '##########',
            ),
            [
                '1,7: Doors on one side start 4, 8 or 12 cells apart, and so on. This one starts 5 after the last',
            ],
        ],
        [
            'a door in a corner',
            draw('++###', '#...#', '#++##'),
            ['1,1: A door can not be in a corner'],
        ],
        [
            'doors without floor behind',
            draw('#++##', '#.#.+', '#..o+', '#####'),
            ['1,2: There is no floor behind this door', '2,5: There is no floor behind this door'],
        ],
        [
            'floor cut off from the doors',
            draw('#++####', '#..#..#', '#..#..#', '#..###+', '#..#..+', '#######'),
            [
                '2,5: This floor can not be reached from every door',
                '4,7: There is no floor behind this door',
                '5,5: This floor can not be reached from every door',
            ],
        ],
        [
            'floor behind a pillar',
            draw('#++##', '#..##', '##o##', '##.##', '#####'),
            ['4,3: This floor can not be reached from every door'],
        ],
        [
            'too few groups',
            draw('#++#', '#12#', '####'),
            ['2,2: Monsters need no place at all or at least 3, and there are 2'],
        ],
        [
            'groups that are left out or there twice',
            draw('#++###', '#1335#', '######'),
            [
                '2,3: There is a group 3, but no 2',
                '2,4: There are several groups 3',
                '2,5: There is a group 5, but no 4',
            ],
        ],
        [
            'two purposes',
            draw('#++#', '#@*#', '####'),
            ['2,3: A room has only one of @, * and $, and only once'],
        ],
        [
            'groups where the boss is',
            draw('#++###', '#123*#', '######'),
            ['2,2: Groups have no place in a room for the boss'],
        ],
        [
            'a block that is no rectangle',
            { ...yard, plan: ['#++###', '#...B#', '#..BB#', '######'] },
            ['2,5: This block of B is not a rectangle, so one of it can not fill it'],
        ],
    ])('is said with row and column: %s', (_, plan, problems) => {
        expect(listProblems(plan)).toEqual(problems);
        expect(parseRoom(plan).room === undefined).toBe(problems.length > 0);
    });

    it('is all in the error for a room that has to be right', () => {
        expect(() => getRoom(draw('#+#', '#?#', '###'))).toThrow(
            /row 1, column 2: .*\nrow 2, column 2: /,
        );
    });
});

describe('a door with a mark', () => {
    const marked = draw('#++##==#', '-......#', '-......#', '#......#', '###--###');

    it('is for any path, the main one or a side path', () => {
        expect(getRoom(marked).doors.map(({ side, mark }) => [side, mark])).toEqual([
            ['top', 'any'],
            ['top', 'main'],
            ['left', 'side'],
            ['bottom', 'side'],
        ]);
        // Shut, as all doors are.
        expect(getRoom(marked).rows[0]).toBe('########');
    });

    it('keeps it however the room is turned, and as far from the others', () => {
        for (const { doors } of listTurnings(marked)) {
            expect(doors.map(({ mark }) => mark).sort()).toEqual(['any', 'main', 'side', 'side']);
            const [any, main] = ['any', 'main'].map((one) =>
                doors.find(({ mark }) => mark === one),
            );
            expect(any?.side).toBe(main?.side);
        }
    });

    it('is one door only with one mark', () => {
        expect(listProblems(draw('#+=#', '#..#', '####'))).toEqual([
            '1,2: This door is 1 wide, rather than 2',
            '1,3: This door is 1 wide, rather than 2',
        ]);
    });
});

describe('a turned room', () => {
    it('is mirrored left to right', () => {
        const { plan, pieces } = mirrorRoom(yard);
        expect(plan.slice(0, 4)).toEqual(['####++###', '#......c#', '#.o..1..#', '#...BBB.+']);
        expect(pieces?.B?.turn).toBeCloseTo(-0.5);
        expect(mirrorRoom(mirrorRoom(yard)).plan).toEqual(yard.plan);
    });

    it('goes counterclockwise by a quarter, as props turn', () => {
        // What is to the south comes to the east.
        const { plan, pieces } = turnRoom({ ...yard, plan: ['####', '#..#', '#c.#', '#++#'] });
        expect(plan).toEqual(['####', '#..+', '#.c+', '####']);
        expect(pieces?.B?.turn).toBeCloseTo(0.5 + Math.PI / 2);
        const around = turnRoom(turnRoom(turnRoom(turnRoom(yard))));
        expect(around.plan).toEqual(yard.plan);
    });

    it.each([
        ['any', 8],
        ['mirrored', 2],
        ['fixed', 1],
    ] as const)('comes in as many ways as it may: %s', (turns, count) => {
        const rooms = listTurnings({ ...yard, turns });
        expect(new Set(rooms.map(({ rows }) => rows.join())).size).toBe(count);
        // The camera looks from the bottom, so what is at the top stays there.
        if (turns !== 'any')
            for (const { doors } of rooms) expect(doors.map(({ side }) => side)).toContain('top');
        for (const { groups, pieces, doors } of rooms) {
            expect(groups).toHaveLength(3);
            expect(pieces).toHaveLength(4);
            expect(doors).toHaveLength(2);
        }
    });
});
