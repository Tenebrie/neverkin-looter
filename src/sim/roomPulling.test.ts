import { describe, expect, it } from 'vitest';
import { chooseFrom, drawBox, hub, rollRoomSet, roomSets } from '../../tests/support/roomSets.ts';
import { createRng } from './rng.ts';
import { pullRooms } from './roomPulling.ts';
import { digWays, spaceRooms } from './roomSpacing.ts';
import type { RoomChoice } from './roomWalk.ts';
import { listMissingRooms, walkRooms } from './roomWalk.ts';

const seeds = Array.from({ length: 60 }, (_, seed) => seed);

/** The same dungeon before and after its rooms are pulled together. */
function pull(rooms: readonly RoomChoice[], seed: number) {
    const options = { path: 10, branches: 5, room: [6, 9], end: 11, rooms } as const;
    const walk = walkRooms(createRng(seed), options);
    const spacing = spaceRooms(walk.rooms, walk.links);
    const before = digWays(walk.links, spacing);
    return { before, after: digWays(walk.links, pullRooms(walk.links, spacing)) };
}
type Dug = ReturnType<typeof digWays>;
const listLengths = ({ passages }: Dug) => passages.map(({ way }) => way.length);
const sum = (list: readonly number[]) => list.reduce((all, one) => all + one, 0);

const random = Array.from({ length: 200 }, (_, seed) => rollRoomSet(createRng(seed))).filter(
    (rooms) => listMissingRooms(rooms).length === 0,
);

describe('rooms that are pulled together', () => {
    it.each([
        ...Object.entries(roomSets).map(([name, rooms]) => ({ name, sets: [rooms] })),
        { name: 'any rooms that lack nothing', sets: random },
    ])('are the same, with no longer passages, and never too close: $name', ({ sets }) => {
        expect(sets.length).toBeGreaterThan(0);
        for (const seed of seeds) {
            const { before, after } = pull(sets[seed % sets.length] ?? [], seed);
            expect(after.rooms.map(({ room }) => room)).toEqual(
                before.rooms.map(({ room }) => room),
            );
            const listDoors = ({ passages }: Dug) =>
                passages.map(({ from, to }) => [from.side, from.mark, to.side, to.mark]);
            expect(listDoors(after)).toEqual(listDoors(before));
            const lengths = listLengths(before);
            for (const [index, length] of listLengths(after).entries()) {
                expect(length).toBeLessThanOrEqual(lengths[index] ?? 0);
                expect(length).toBeGreaterThanOrEqual(3);
            }
            const close = after.rooms.filter((a, index) =>
                after.rooms.slice(index + 1).some((b) => {
                    const across = Math.max(
                        b.column - a.column - a.room.columns,
                        a.column - b.column - b.room.columns,
                    );
                    const down = Math.max(
                        b.row - a.row - a.room.rows.length,
                        a.row - b.row - b.room.rows.length,
                    );
                    return Math.max(across, down) < 4;
                }),
            );
            expect(close).toEqual([]);
        }
    });

    it('have far shorter ways around a hub, and still bends', () => {
        const rooms = chooseFrom(
            hub,
            drawBox([9, 7], { top: [2], right: [4], bottom: [6], left: [1] }),
            drawBox([6, 6], { top: [3] }, { sign: '$' }),
        );
        const all = seeds.map((seed) => pull(rooms, seed));
        const [before, after] = (['before', 'after'] as const).map((when) =>
            all.flatMap((one) => listLengths(one[when])),
        );
        const countLong = (list: readonly number[] = []) => list.filter((one) => one > 12).length;
        expect(countLong(before)).toBeGreaterThan(20);
        expect(countLong(after)).toBeLessThan(countLong(before) / 2);
        expect(sum(after ?? [])).toBeLessThan(sum(before ?? []));
        const bent = all.flatMap(({ after: { passages } }) =>
            passages.filter(({ way: [first, ...others] }) => {
                const last = others.at(-1);
                return first?.column !== last?.column && first?.row !== last?.row;
            }),
        );
        expect(bent.length).toBeGreaterThan(seeds.length);
    });
});
