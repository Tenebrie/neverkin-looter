import { describe, expect, it } from 'vitest';
import type { Dungeon } from '../sim/dungeon.ts';
import { isOpen } from '../sim/dungeon.ts';
import { createRng } from '../sim/rng.ts';
import type { Vec2 } from '../sim/world.ts';
import { places } from './allPlaces.ts';
import { rift } from './riftContent.ts';

const seeds = Array.from({ length: 120 }, (_, seed) => seed);
const open = (seed: number, players = 1) =>
    rift.generate(createRng(seed), players, 1, { seen: [], asked: 'wetfield' });

/** Every cell that one can walk to from a place, as `column,row`. Pillars and all that is large are in the way. */
function walkFrom({ origin, cell, rows }: Dungeon, from: Vec2) {
    const toKey = ({ x, y }: Vec2) =>
        `${Math.floor((x - origin.x) / cell)},${Math.floor((y - origin.y) / cell)}`;
    const seen = new Set([toKey(from)]);
    for (const key of seen) {
        const [column = 0, row = 0] = key.split(',').map(Number);
        for (const [x, y] of [
            ...([[1, 0] as const, [-1, 0] as const] as const),
            ...([[0, 1] as const, [0, -1] as const] as const),
        ])
            if (rows[row + y]?.[column + x] === '.') seen.add(`${column + x},${row + y}`);
    }
    return { reaches: (to: Vec2) => seen.has(toKey(to)), count: seen.size };
}

describe('a rift in Wetfield', () => {
    it('leads past everything it has to show to its boss, in every one', () => {
        for (const seed of seeds) {
            const { dungeon, props, boss } = open(seed);
            if (!boss) throw new Error(`Nobody at the end of rift ${seed}`);
            const count = (kind: string) => props.filter((prop) => prop.kind === kind).length;
            // The landmark, the quiet room and the three rooms of which each comes up once.
            expect([count('moonlight'), count('teaCupFirst'), count('mallSign')]).toEqual([
                1, 1, 1,
            ]);
            expect([count('counter'), count('tableIsland')]).toEqual([10, 12]);
            expect(count('parkedTrolleysEnd')).toBe(4);
            expect(count('escalator')).toBe(2);
            const { reaches, count: walked } = walkFrom(dungeon, dungeon.entrance);
            expect(reaches(boss.position), `the end of rift ${seed}`).toBe(true);
            expect(walked).toBe([...dungeon.rows.join('')].filter((value) => value === '.').length);
        }
    });

    it('has chests in every side room but the quiet one, where nobody and nothing stands in them', () => {
        const [fewest, most] = places.wetfield.layout.sides;
        const counts = new Set<number>();
        for (const seed of seeds) {
            const { entities = [], props, dungeon, monsters } = open(seed);
            const shops = props.filter(({ kind }) => kind === 'glassFront').length / 8;
            // A tea parlor may be where another shop would have been. The quiet room has such a window too.
            const parlors = props.filter(({ kind }) => kind === 'teaWindow').length - 1;
            expect(shops + parlors).toBeGreaterThanOrEqual(2);
            expect(shops).toBeLessThanOrEqual(4);
            expect(entities.length).toBeGreaterThanOrEqual(Math.max(shops, fewest));
            expect(entities.length).toBeLessThanOrEqual(most);
            counts.add(entities.length);
            for (const { position } of entities) {
                const isNear = (one: { position: Vec2 }, away: number) =>
                    Math.hypot(one.position.x - position.x, one.position.y - position.y) < away;
                expect(isOpen(dungeon, position)).toBe(true);
                expect(entities.filter((one) => isNear(one, 1.7))).toHaveLength(1);
                expect(monsters.filter((one) => isNear(one, 1.5))).toEqual([]);
            }
        }
        expect(counts.size).toBe(most - fewest + 1);
    });

    it('has nobody in it who doesn’t look towards the end', () => {
        for (const seed of seeds.slice(0, 30)) {
            const { props, boss } = open(seed);
            const end = boss?.position;
            const watching = props.filter(({ kind }) => kind.startsWith('mannequin'));
            expect(watching.length).toBeGreaterThan(8);
            for (const { position, turn = 0 } of watching) {
                const [x, y] = [(end?.x ?? 0) - position.x, (end?.y ?? 0) - position.y];
                expect(Math.sin(turn) * x + Math.cos(turn) * y).toBeCloseTo(Math.hypot(x, y), 4);
            }
        }
    });

    it('has as many cups more on the table as there are players', () => {
        for (const players of [1, 2, 3, 4]) {
            const cups = open(4, players).props.filter(({ kind }) => kind.startsWith('teaCup'));
            expect(cups).toHaveLength(players);
        }
    });

    it('comes up by chance', () => {
        const drawn = new Set(
            seeds.map(
                (seed) => rift.generate(createRng(seed), 1, 1, { seen: [] }).tileset as string,
            ),
        );
        expect(drawn).toContain('wetfield');
    });

    it('has the diva at its end, who never gets what would take her off the beat', () => {
        const seen = new Set<string>();
        for (const seed of seeds) {
            const { boss } = open(seed);
            expect(boss?.kind).toBe('fountainDiva');
            for (const buff of Object.keys(boss?.buffs ?? {})) seen.add(buff);
        }
        expect(seen).toContain('volatile');
        for (const never of places.wetfield.bossNever) expect(seen).not.toContain(never);
    });
});
