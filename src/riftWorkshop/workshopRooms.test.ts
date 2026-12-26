import { beforeEach, describe, expect, it } from 'vitest';
import type { PlaceDef } from '../content/definePlace.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import { emptyDrawing, paint } from './drawing.ts';
import { buildChoices, createRoomDraft, forgetOldDraft } from './roomDraft.ts';
import { describeDrawing, listDrawingProblems, listPlaceProblems } from './roomProblems.ts';
import { toPlan } from './drawingPlan.ts';
import type { RoomAddress, WorkshopRooms } from './workshopRooms.ts';
import { createWorkshopRooms } from './workshopRooms.ts';

const yard: RoomPlan = {
    turns: 'any',
    plan: ['##++##', '#....#', '+....+', '+....+', '#....#', '##++##'],
};
const dock: RoomPlan = { turns: 'fixed', plan: ['##++##', '#....#', '#....#', '######'] };
const spare: RoomPlan = { ...dock, turns: 'mirrored' };
const place = {
    ...{ tileset: {}, pieces: [], monsters: [], boss: 'whale', victory: '' },
    rooms: [
        { drawn: yard, weight: 1 },
        { drawn: dock, weight: 0.4 },
        { rolled: 'box', weight: 1 },
    ],
} as unknown as PlaceDef;

let stored: Map<string, string>;
let address: Partial<RoomAddress>;
let rooms: WorkshopRooms;
const storage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
};
const open = () =>
    createWorkshopRooms(
        { places: { cave: place }, rooms: { dock, spare, yard } },
        createRoomDraft(storage),
        { getAddress: () => address, go: (to) => (address = to) },
    );
beforeEach(() => {
    stored = new Map();
    address = {};
    rooms = open();
});
const someFloor = paint(
    emptyDrawing,
    [
        { column: 4, row: 4 },
        { column: 5, row: 4 },
    ],
    true,
);

describe('the rooms of the workshop', () => {
    it('are those of the game, first the ones that the place has', () => {
        expect(rooms.listNames()).toEqual(['dock', 'yard', 'spare']);
        expect(rooms.getWeight('dock')).toBe(0.4);
        expect(rooms.getWeight('spare')).toBeNull();
        expect(rooms.isNew('dock')).toBe(false);
    });

    it('keep what is drawn after a reload, where it was drawn', () => {
        rooms.open('dock');
        rooms.setDrawing(someFloor);
        rooms = open();
        expect(rooms.getDrawing()).toEqual(someFloor);
        expect(rooms.isChanged('dock')).toBe(true);
        expect(rooms.listUnsent()).toHaveLength(1);
    });

    it('ask for nothing once they are as before', () => {
        rooms.open('dock');
        const before = rooms.getDrawing();
        rooms.setDrawing(someFloor);
        rooms.setDrawing(before);
        rooms.setWeight(2);
        rooms.setWeight(0.4);
        rooms.setTurns('any');
        rooms.setTurns('fixed');
        expect(rooms.listUnsent()).toEqual([]);
    });

    it('are added, renamed and taken back with all about them', () => {
        rooms.addEmpty();
        const first = rooms.getOpen();
        rooms.addEmpty();
        expect(rooms.getOpen()).toBe(first);
        rooms.setDrawing(someFloor);
        rooms.setWeight(2);
        expect(rooms.rename('yard')).toBe(false);
        expect(rooms.rename('pier')).toBe(true);
        expect(rooms.getOpen()).toBe('pier');
        expect(rooms.listNames()).not.toContain(first);
        expect(rooms.getWeight()).toBe(2);
        const [drawn] = rooms.listUnsent();
        if (drawn) rooms.takeBack(drawn);
        expect(rooms.listNames()).toEqual(['dock', 'yard', 'spare']);
        expect(rooms.listUnsent()).toEqual([]);
    });

    it('are one change while they are new, until only a part of them is still to be sent', () => {
        const group = () =>
            rooms
                .groupChanges(rooms.draft.list())
                .map((some) => some.map(({ change }) => change.type));
        rooms.addEmpty();
        rooms.setDrawing(someFloor);
        expect(group()).toEqual([['room', 'weight']]);
        rooms.draft.markSent(rooms.listUnsent(), 'first');
        rooms.setWeight(2);
        expect(group()).toEqual([['room'], ['weight']]);
        rooms.open('dock');
        rooms.setDrawing(someFloor);
        rooms.setWeight(2);
        expect(group()).toEqual([['room'], ['weight'], ['room'], ['weight']]);
    });

    it('can’t be renamed once the game has them', () => {
        rooms.open('dock');
        expect(rooms.rename('pier')).toBe(false);
    });

    it('go back and forth step by step, to the room that it is about', () => {
        rooms.open('dock');
        rooms.setDrawing(someFloor);
        rooms.open('yard');
        rooms.setWeight(null);
        expect(rooms.getWeight('yard')).toBeNull();
        rooms.undo();
        expect(rooms.getWeight('yard')).toBe(1);
        rooms.undo();
        expect(rooms.getPlan('dock')).toBe(dock);
        rooms.redo();
        expect(rooms.getOpen()).toBe('dock');
        rooms.redo();
        expect(rooms.getWeight('yard')).toBeNull();
        rooms.undo();
        rooms.setWeight(2);
        rooms.redo();
        expect(rooms.getWeight('yard')).toBe(2);
    });

    it('are forgotten in another game, which can be taken back', () => {
        expect(forgetOldDraft(rooms.draft, storage, 'one')).toBe(false);
        rooms.setDrawing(someFloor);
        expect(forgetOldDraft(rooms.draft, storage, 'one')).toBe(false);
        expect(forgetOldDraft(rooms.draft, storage, null)).toBe(false);
        expect(forgetOldDraft(rooms.draft, storage, 'two')).toBe(true);
        expect(rooms.draft.list()).toEqual([]);
        rooms.undo();
        expect(rooms.draft.list()).toHaveLength(1);
    });
});

describe('what is wrong', () => {
    it('is marked on all of the floor that it is about', () => {
        const drawing = paint(someFloor, [{ column: 9, row: 9 }], true);
        const placed = toPlan(drawing, 'any');
        const problems = listDrawingProblems(drawing, placed);
        expect(problems.length).toBeGreaterThan(0);
        for (const { text } of problems) expect(text).not.toMatch(/[#+@$*]/);
        expect(listDrawingProblems(emptyDrawing, toPlan(emptyDrawing, 'any'))).toHaveLength(1);
    });

    it('is also what the place would miss', () => {
        expect(listPlaceProblems(rooms.listChoices(), 6)).toEqual([]);
        expect(listPlaceProblems([{ drawn: dock, weight: 1 }], 6)).not.toEqual([]);
    });

    it('goes by the rules that rooms have in their place, which stay as a room is drawn anew', () => {
        const choices = [
            { drawn: dock, weight: 1, rule: 'once' },
            { drawn: yard, weight: 2 },
        ] as const;
        const next = { dock: spare, yard };
        expect(
            buildChoices({ rooms: { dock, yard }, choices }, next, { dock: 3, yard: 2 }),
        ).toEqual([
            { drawn: spare, weight: 3, rule: 'once' },
            { drawn: yard, weight: 2 },
        ]);
    });

    it('is nothing for a good room, which is described', () => {
        rooms.open('yard');
        const drawing = rooms.getDrawing();
        const placed = toPlan(drawing, 'any');
        expect(listDrawingProblems(drawing, placed)).toEqual([]);
        expect(describeDrawing(drawing, placed)).toBe('64 m² of floor, doors on 4 sides, no fight');
    });
});
