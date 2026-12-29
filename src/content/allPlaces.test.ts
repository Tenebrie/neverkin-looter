import { describe, expect, it } from 'vitest';
import { chooseFrom, drawBox, hub, twoDoors } from '../../tests/support/roomSets.ts';
import { strictHost } from '../../tests/support/host.ts';
import { carveDungeon, hasStraightWay, isOpen, LONGEST_PASSAGE } from '../sim/dungeon.ts';
import { createRng } from '../sim/rng.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import { getRoom, listTurnings, parseRoom } from '../sim/roomPlan.ts';
import { listMissingRooms } from '../sim/roomWalk.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { places } from './allPlaces.ts';
import type { PlaceDef } from './definePlace.ts';
import { content } from './gameContent.ts';
import { generateRift, generateRoomIn, rift } from './riftContent.ts';

describe.each(Object.entries<PlaceDef>(places))('the place %s', (name, place) => {
    const drawings = place.rooms.flatMap((choice) => ('drawn' in choice ? [choice.drawn] : []));

    it('has rooms without mistakes, however they are turned', () => {
        for (const drawing of drawings) {
            expect(parseRoom(drawing).problems).toEqual([]);
            expect(() => listTurnings(drawing)).not.toThrow();
            for (const { prop } of getRoom(drawing).pieces)
                expect(Object.keys(content.props)).toContain(prop);
        }
    });

    it('has three moods or more, and its rifts are in each of them by chance', () => {
        const moods = Object.keys(place.tileset.moods);
        expect(moods.length).toBeGreaterThanOrEqual(3);
        const world = createWorld(5);
        const { interventions } = createSimulation(content, world, strictHost);
        const hero = spawnActor(world, content, 'player', { x: 0, y: 0 });
        const seen = Array.from({ length: 30 }, () => {
            interventions.openRift(hero, 1, { asked: name });
            return world.rift?.mood;
        });
        expect(new Set(seen)).toEqual(new Set(moods));
    });

    it('fills each of its rooms by itself, for the rift workshop', () => {
        for (const plan of drawings) {
            const drawn = { plan, at: { column: 0, row: 0 }, space: 26 };
            const { groups } = getRoom(plan);
            const { monsters = [], dungeon } = generateRoomIn(createRng(3), name, drawn, 4) ?? {};
            const hasBoss = place.boss !== undefined && plan.plan.join('').includes('*');
            expect(monsters.length > 0).toBe(groups.length > 0 || hasBoss);
            for (const { position } of monsters)
                expect(dungeon && isOpen(dungeon, position)).toBe(true);
        }
        expect(
            generateRoomIn(
                createRng(3),
                'toString',
                { plan: { turns: 'any', plan: ['...'] }, at: { column: 0, row: 0 }, space: 26 },
                1,
            ),
        ).toBeUndefined();
    });

    it('has a room for wherever a rift may go', () => {
        expect(listMissingRooms(place.rooms, { path: place.layout.path })).toEqual([]);
    });

    it('has rooms that come close to each other', () => {
        const { layout, rooms } = place;
        const [, branches] = layout.branches;
        for (let seed = 0; seed < 200; seed++) {
            const { passages } = carveDungeon(createRng(seed), {
                ...{ cell: 2, path: layout.path, branches, rooms },
                ...{ room: layout.room, end: layout.end },
            });
            for (const { points } of passages)
                expect(points.length).toBeLessThanOrEqual(LONGEST_PASSAGE);
        }
    });
});

describe('who lives in a rift', () => {
    const harbour: PlaceDef = places.drownedHarbour;
    const seeds = Array.from({ length: 200 }, (_, seed) => seed);

    it('stand with their unit, where no wall is between them and the middle of it', () => {
        for (const seed of seeds) {
            const { dungeon, monsters } = rift.generate(createRng(seed), 1, 1 + (seed % 10));
            const units = Map.groupBy(monsters, ({ unit }) => unit?.id);
            const { origin, cell, rows } = dungeon;
            // The places of groups are middles of cells, and those of stragglers are corners.
            const spots = rows.flatMap((line, row) =>
                [...line].flatMap((_value, column) =>
                    [0, 0.5].map((half) => ({
                        x: origin.x + (column + half) * cell,
                        y: origin.y + (row + half) * cell,
                    })),
                ),
            );
            for (const members of units.values()) {
                const [first] = members;
                if (!first || members.length === 1) continue;
                const near = spots.filter(
                    ({ x, y }) => Math.hypot(x - first.position.x, y - first.position.y) < 12,
                );
                const isShared = near.some((spot) =>
                    members.every(({ position }) => hasStraightWay(dungeon, spot, position, 0.5)),
                );
                expect(isShared, `${first.kind} in rift ${seed}`).toBe(true);
            }
        }
    });

    it('stay the same when a room is drawn anew, or has no fight', () => {
        const everyone = (place: PlaceDef, seed: number) => {
            const { monsters, boss } = generateRift(createRng(seed), place, 1, 6);
            const list = [...monsters, ...(boss ? [boss] : [])].map(
                ({ kind, buffs, label, unit }) => JSON.stringify([kind, buffs, label, unit?.size]),
            );
            return list.sort();
        };
        const doors = ['#++#', '+..+', '+..+', '#++#'];
        const quiet: RoomPlan = { turns: 'any', plan: doors };
        const others: PlaceDef = {
            ...harbour,
            rooms: [
                { drawn: quiet, weight: 5 },
                { rolled: 'hall', weight: 1 },
            ],
        };
        // With two passages between many of its rooms.
        const parallel: PlaceDef = {
            ...harbour,
            rooms: chooseFrom(hub, twoDoors, drawBox([5, 5], { top: [2] }, { sign: '$' })),
        };
        for (const seed of seeds.slice(0, 40)) {
            const usual = everyone(harbour, seed);
            expect(everyone(others, seed)).toEqual(usual);
            expect(everyone(parallel, seed)).toEqual(usual);
        }
    });
});

it('says for every place that its boss is dead, and for rifts from before there were several', () => {
    expect(rift.getVictory('drownedHarbour')).toBe(places.drownedHarbour.victory);
    expect(rift.getVictory(undefined)).toBe(places.drownedHarbour.victory);
    expect(rift.getVictory('toString')).toBe(places.drownedHarbour.victory);
});
