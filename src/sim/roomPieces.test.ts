import { describe, expect, it } from 'vitest';
import { chooseFrom, drawBox, hub } from '../../tests/support/roomSets.ts';
import { carveDungeon, carveRoom } from './dungeon.ts';
import { createRng } from './rng.ts';
import type { RoomPlan } from './roomPlan.ts';
import { getRoom, listTurnings, parseRoom } from './roomPlan.ts';

const hallPieces = {
    S: { prop: 'statue', fills: 'spot', turn: 'end' },
    B: { prop: 'boat', fills: 'block', ground: 'water' },
    T: { prop: 'table', fills: 'block', perPlayer: ['cupA', 'cupB', 'cupC'] },
} as const;
const hall: RoomPlan = {
    turns: 'half',
    pieces: hallPieces,
    plan: ['####++####', '#........#', '#S.~BB~..+', '#..~~~~..+', '#TT......#', '####++####'],
};

describe('water and small things in a drawing', () => {
    it('are cells of their own, and something small leaves its cell free', () => {
        const { rows, pieces } = getRoom(hall);
        expect(rows[3]).toBe('#..~~~~..#');
        expect(rows[2]).toBe('#..~,,~..#');
        expect(rows[4]).toBe('#xx......#');
        expect(pieces.map(({ prop, turn }) => [prop, turn])).toContainEqual(['statue', 'end']);
    });

    it('keep floor behind water from being reached only over it', () => {
        const plan = ['####++####', '#........#', '#~~~~~~~~#', '#........#', '##########'];
        expect(parseRoom({ turns: 'half', plan }).problems).not.toEqual([]);
    });

    it('can lie across the picture whichever way the room is turned', () => {
        const turned = listTurnings(hall);
        expect(turned.length).toBeGreaterThan(1);
        for (const { columns } of turned) expect(columns).toBe(10);
    });
});

describe('what stands in a dungeon', () => {
    const sides = { left: [2], right: [2], top: [2], bottom: [2] };
    const start = drawBox([8, 8], sides, { sign: '@' });
    const end = drawBox([10, 10], sides, { sign: '*' });
    const store = drawBox([6, 6], sides, { sign: '$' });
    const statues: RoomPlan = {
        ...hall,
        plan: ['####++####', '#........#', '+..~BB~..+', '+..~~~~..+', '#S.1.2.3.#', '####++####'],
        pieces: { S: hallPieces.S, B: hallPieces.B },
    };

    it('looks to where the dungeon ends, if it is drawn so', () => {
        let count = 0;
        for (let seed = 0; seed < 40; seed++) {
            const { rooms } = carveDungeon(createRng(seed), {
                ...{ cell: 2, path: 6, branches: 0, room: [6, 9], end: 10 },
                rooms: chooseFrom(start, end, store, hub, statues),
            });
            const goal = rooms.find(({ role }) => role === 'end')?.purpose;
            const watching = rooms
                .flatMap(({ props }) => props)
                .filter(({ kind }) => kind === 'statue');
            count += watching.length;
            for (const { position, turn } of watching)
                expect(turn).toBeCloseTo(
                    Math.atan2((goal?.x ?? 0) - position.x, (goal?.y ?? 0) - position.y),
                );
        }
        expect(count).toBeGreaterThan(20);
    });

    it('has something more for each player, where it is drawn so', () => {
        const count = (players?: number) =>
            carveRoom(
                hall,
                { column: 0, row: 0 },
                { cell: 2, space: 20, ...(players !== undefined && { players }) },
            )
                ?.rooms.flatMap(({ props }) => props)
                .filter(({ kind }) => kind.startsWith('cup')).length;
        expect([undefined, 1, 2, 3, 4].map(count)).toEqual([1, 1, 2, 3, 3]);
    });
});
