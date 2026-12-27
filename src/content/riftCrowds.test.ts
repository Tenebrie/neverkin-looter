import { describe, expect, it } from 'vitest';
import { rift } from './riftContent.ts';
import { isSwarm } from './riftCasts.ts';
import type { Monster } from './riftCasts.ts';
import type { PlacedMonster } from '../sim/rift.ts';
import { createRng } from '../sim/rng.ts';

const seeds = Array.from({ length: 200 }, (_, seed) => seed);
const open = (seed: number, level: number, asked: string) =>
    rift.generate(createRng(seed), 1, level, { seen: [], asked }).monsters;

/** The most of these within 10 m of one of them. */
const findFullest = (monsters: readonly PlacedMonster[]): PlacedMonster[] =>
    monsters
        .map(({ position: { x, y } }) =>
            monsters.filter(({ position }) => Math.hypot(position.x - x, position.y - y) < 10),
        )
        .reduce((most, some) => (some.length > most.length ? some : most), []);

const countSwarms = (monsters: readonly PlacedMonster[]): number =>
    new Set(monsters.filter(({ kind }) => isSwarm(kind as Monster)).map(({ unit }) => unit?.id))
        .size;

// Most of Wetfield's side rooms are quiet or have no place for a fight, so there are fewer of them than fights.
describe.each(['wetfield', 'drownedHarbour'])('no spot of a rift in %s', (place) => {
    it('has more than 30 monsters in the first rift', () => {
        const full = seeds.filter((seed) => findFullest(open(seed, 1, place)).length > 30);
        expect(full).toEqual([]);
    });

    // The room that is about them has two, and may have one next door.
    it.each([4, 6, 10])('has more than three swarms, at level %i', (level) => {
        const full = seeds.filter((seed) => countSwarms(findFullest(open(seed, level, place))) > 3);
        expect(full).toEqual([]);
    });
});
