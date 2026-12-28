import { describe, expect, it } from 'vitest';
import { getDamageDealt, getMaxHealth } from '../sim/actorStats.ts';
import type { BuffDef } from '../sim/buffs.ts';
import { isOpen } from '../sim/dungeon.ts';
import { createRng } from '../sim/rng.ts';
import { getSkillMix } from '../sim/stats.ts';
import type { Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import { places } from './allPlaces.ts';
import { eliteBuffs } from './eliteModifiers.ts';
import { content } from './gameContent.ts';
import { getCasts } from './riftCasts.ts';
import { generateRoomIn, rift } from './riftContent.ts';
import { getAverageRares, SPECIAL_PLACES } from './specialPacks.ts';

const getBuff = (name: string): BuffDef => content.buffs[name as keyof typeof content.buffs];

/** The kinds of props that stand on cells of their own. */
const pillars: string[] = [...content.tilesets.drownedHarbour.props.pillars];

/** What rooms can name that stands on cells of its own. */
const large = new Set<string>(
    Object.values(places).flatMap(({ pieces }) => pieces.map(({ piece }) => piece.prop)),
);

/** A rift in the harbour, which most of this is about. Others have tests of their own. */
const openHarbour = (seed: number, players = 1, level = 1) =>
    rift.generate(createRng(seed), players, level, { seen: [], asked: 'drownedHarbour' });

const seeds = Array.from({ length: 40 }, (_, seed) => seed);

it.each(seeds)(
    'has all the clutter that a room is drawn with, turned into the room (seed %i)',
    (seed) => {
        const plan: RoomPlan = {
            turns: 'any',
            plan: ['##++###', '#c...c#', '#..c..#', '###.###', '###c###', '#######'],
        };
        const drawn = { plan, at: { column: 0, row: 0 }, space: 10 };
        const { props = [] } = generateRoomIn(createRng(seed), 'drownedHarbour', drawn, 1) ?? {};
        expect(props.map(({ turn }) => turn)).toEqual([0.4, -0.4, 0, 0]);
    },
);

it.each(seeds)('puts everything in a rift on open floor (seed %i)', (seed) => {
    const { dungeon, props, monsters, boss, entities = [] } = openHarbour(seed, 1);
    const { origin, cell, rows } = dungeon;
    /** Whether it is one of the large things that a room names, which lie on cells of their own. */
    const isLarge = ({ kind, position: { x, y } }: { kind: string; position: Vec2 }) =>
        large.has(kind) &&
        rows[Math.floor((y - origin.y) / cell)]?.[Math.floor((x - origin.x) / cell)] === 'x';
    const misplaced = [
        ...props.filter((prop) => !isLarge(prop)),
        ...[...monsters, ...(boss ? [boss] : []), ...entities],
    ].filter(({ kind, position }) => !pillars.includes(kind) && !isOpen(dungeon, position));
    expect(misplaced).toEqual([]);
    expect(props.some(({ kind }) => kind === 'wayLamp')).toBe(true);
    const sideRooms = entities.length;
    // Two at every passage to one, of which there may be several side by side.
    const lamps = props.filter(({ kind }) => kind === 'sideLamp').length;
    expect(lamps % 2).toBe(0);
    expect(lamps).toBeGreaterThanOrEqual(sideRooms * 2);
    expect(sideRooms).toBeGreaterThanOrEqual(3);
    expect(sideRooms).toBeLessThanOrEqual(6);
    // Each has a chest, with room to walk around it.
    expect(entities.map(({ kind }) => kind)).toEqual(
        Array.from({ length: sideRooms }, () => 'sideChest'),
    );
    for (const { position } of entities) {
        for (let turn = 0; turn < 8; turn++) {
            const angle = (turn / 8) * Math.PI * 2;
            const x = position.x + Math.cos(angle) * 2;
            const y = position.y + Math.sin(angle) * 2;
            expect(isOpen(dungeon, { x, y })).toBe(true);
        }
        const gap = (other: { position: { x: number; y: number } }) =>
            Math.hypot(other.position.x - position.x, other.position.y - position.y);
        expect(Math.min(...props.map(gap))).toBeGreaterThan(2);
        expect(Math.min(...monsters.map(gap))).toBeGreaterThan(1.5);
    }
});

it.each(seeds)('has a pillar on every cell for one, and one kind in a room (seed %i)', (seed) => {
    const { dungeon, props, tileset } = openHarbour(seed, 1);
    expect(Object.keys(content.tilesets)).toContain(tileset);
    const standing = props.filter(({ kind }) => pillars.includes(kind));
    const cells = dungeon.rows.join('').split('o').length - 1;
    expect(new Set(standing.map(({ position: { x, y } }) => `${x},${y}`)).size).toBe(cells);
    expect(standing).toHaveLength(cells);
    // Closer to each other than any two rooms are.
    for (const one of standing) {
        for (const other of standing) {
            const { x, y } = one.position;
            if (Math.hypot(other.position.x - x, other.position.y - y) < 5)
                expect(other.kind).toBe(one.kind);
        }
    }
});

describe('who lives in a rift', () => {
    const kindsAt = (level: number, seed: number) => [
        ...new Set(openHarbour(seed, 1, level).monsters.map(({ kind }) => kind)),
    ];

    it('are at most three kinds, and not the same ones every time', () => {
        for (const level of [1, 2, 3, 4, 5, 10]) {
            const casts = seeds.map((seed) => kindsAt(level, seed).sort());
            for (const kinds of casts) expect(kinds.length).toBeLessThanOrEqual(3);
            const different = new Set(casts.map((kinds) => kinds.join())).size;
            expect(different).toBeGreaterThanOrEqual(level === 1 ? 1 : 3);
        }
    });

    it('are only rats at first, and somebody new at every level after that', () => {
        const seen = new Set<string>();
        for (const level of [1, 2, 3, 4, 5]) {
            const known = new Set(seen);
            for (const seed of seeds) {
                const kinds = kindsAt(level, seed);
                expect(kinds.some((kind) => !known.has(kind))).toBe(true);
                for (const kind of kinds) seen.add(kind);
            }
            if (level === 1) expect([...seen].sort()).toEqual(['quillRat', 'runt']);
        }
    });

    it('come at you and keep away, in every cast', () => {
        for (const level of [1, 2, 3, 4, 5, 9]) {
            const casts = getCasts(places.drownedHarbour.monsters, level);
            expect(casts.length).toBeGreaterThan(0);
            for (const { melee, ranged } of casts) {
                expect(melee.length).toBeGreaterThan(0);
                expect(ranged.length).toBeGreaterThan(0);
                expect(melee).not.toEqual(['swarmRat']);
            }
        }
    });

    it('have someone to help them from level 5 on, who is never without them', () => {
        const helped = (level: number) =>
            seeds.flatMap((seed) => {
                const { monsters } = openHarbour(seed, 1, level);
                const menders = monsters.filter(({ kind }) => kind === 'mender');
                for (const { position } of menders) {
                    const isNear = ({ kind, position: other }: (typeof monsters)[number]) =>
                        kind !== 'mender' &&
                        Math.hypot(other.x - position.x, other.y - position.y) < 12;
                    expect(monsters.some(isNear)).toBe(true);
                }
                return menders;
            }).length;
        expect(helped(4)).toBe(0);
        expect(helped(5)).toBeGreaterThan(seeds.length);
        expect(helped(10)).toBeGreaterThan(0);
    });

    it('come in groups of different sizes, and rare ones alone or as a swarm', () => {
        for (const level of [1, 2, 3]) {
            const { monsters } = openHarbour(level, 1, level);
            const sizes = new Set(monsters.map(({ unit }) => unit?.size));
            for (const size of [1, 2, 3]) expect(sizes).toContain(size);
            for (const { kind, buffs, unit } of monsters)
                if (buffs && 'rare' in buffs && kind !== 'swarmRat') expect(unit?.size).toBe(1);
        }
    });

    it('are never too many in all', () => {
        for (const level of [3, 5, 10])
            for (const seed of seeds)
                expect(openHarbour(seed, 1, level).monsters.length).toBeLessThan(260);
    });
});

describe('the rares of a rift', () => {
    const many = Array.from({ length: 120 }, (_, seed) => seed);
    /** How many units with a rank each of many rifts has. */
    const countAt = (level: number, rank: 'rare' | 'magic') =>
        many.map((seed) => {
            const { monsters } = openHarbour(seed, 1, level);
            const ranked = monsters.filter(({ buffs }) => buffs && rank in buffs);
            return new Set(ranked.map(({ unit }) => unit?.id)).size;
        });
    const average = (counts: number[]) => counts.reduce((sum, one) => sum + one, 0) / counts.length;

    it('are none in the first, and one at most in the second, not every time', () => {
        expect(new Set(countAt(1, 'rare'))).toEqual(new Set([0]));
        expect(new Set(countAt(2, 'rare'))).toEqual(new Set([0, 1]));
    });

    it('become more with every level, evenly, up to all of them at level 10', () => {
        const averages = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((level) =>
            average(countAt(level, 'rare')),
        );
        for (const [index, found] of averages.entries()) {
            expect(found).toBeGreaterThan(averages[index - 1] ?? -1);
            expect(Math.abs(found - index / 3)).toBeLessThan(0.15);
            expect(getAverageRares(index + 1)).toBeCloseTo(index / 3);
        }
        expect(new Set(countAt(10, 'rare'))).toEqual(new Set([SPECIAL_PLACES]));
        expect(getAverageRares(14)).toBe(SPECIAL_PLACES);
    });

    it('have few magic packs beside them at first, about three, and then more', () => {
        // Most magic packs are two units, and a swarm is one.
        const [first, middle, last] = [1, 5, 10].map((level) => average(countAt(level, 'magic')));
        expect(first).toBeGreaterThan(5);
        expect(first).toBeLessThan(7);
        expect(middle).toBeGreaterThan(first ?? 0);
        expect(last).toBeGreaterThan(middle ?? 0);
    });
});

describe('the monsters of a rift', () => {
    const spawnAll = (seed: number, players: number, level = 1) => {
        const world = createWorld();
        const { monsters, boss } = openHarbour(seed, players, level);
        return [...monsters, ...(boss ? [boss] : [])].map((one) =>
            spawnActor(world, content, one.kind, one.position, one),
        );
    };

    it.each(seeds)('always include a few special ones at level 10 (seed %i)', (seed) => {
        const everyone = spawnAll(seed, 1, 10);
        const rares = everyone.filter(({ buffs }) => 'rare' in buffs);
        const ids = [...new Set(rares.map(({ unit }) => unit?.id))];
        expect(ids).toHaveLength(3);
        for (const id of ids) {
            const members = rares.filter(({ unit }) => unit?.id === id);
            expect(members).toHaveLength(members[0]?.unit?.size ?? 0);
            // One name, and the same modifiers on all.
            expect(members.filter(({ label }) => label)).toEqual([members[0]]);
            for (const { buffs } of members) {
                expect(Object.keys(buffs)).toEqual(Object.keys(members[0]?.buffs ?? {}));
                const modifiers = Object.keys(buffs).filter((name) => 'name' in getBuff(name));
                expect(modifiers.length).toBeGreaterThanOrEqual(2);
            }
        }
        expect(everyone.filter(({ buffs }) => 'magic' in buffs).length).toBeGreaterThanOrEqual(6);
        expect(spawnAll(seed, 1).length).toBeLessThan(150);
    });

    it('are as much to kill as a rare swarm as as a rare brute', () => {
        const total = (kind: string, size: number) =>
            Array.from({ length: size }, () =>
                spawnActor(
                    createWorld(),
                    content,
                    kind,
                    { x: 0, y: 0 },
                    { buffs: { rare: 1 }, unit: { id: 1, size } },
                ),
            ).reduce((sum, { health }) => sum + health, 0);
        for (const size of [8, 10, 12]) {
            const ratio = total('swarmRat', size) / total('brute', 1);
            expect(ratio).toBeGreaterThan(0.8);
            expect(ratio).toBeLessThan(1.2);
        }
    });

    it('have more health for more players', () => {
        const total = (players: number) =>
            spawnAll(1, players).reduce((sum, { health }) => sum + health, 0);
        expect(total(2)).toBeCloseTo(total(1) * 1.5);
        expect(total(4)).toBeGreaterThan(total(3));
    });

    it('are led by a boss with a type of its own and two modifiers, not always the same', () => {
        const seen = new Set<string>();
        for (const seed of seeds) {
            const { boss } = openHarbour(seed, 1);
            if (!boss) throw new Error('No boss');
            const actor = spawnActor(createWorld(), content, boss.kind, { x: 0, y: 0 }, boss);
            const names = Object.keys(actor.buffs).filter((name) => 'name' in getBuff(name));
            const aligned = names.filter((name) => getBuff(name).types);
            expect(aligned).toHaveLength(1);
            expect(names).toHaveLength(3);
            // All it does by itself is of that type.
            const types = getBuff(aligned[0] ?? '').types;
            for (const skill of content.actors.unhugged.skills)
                expect(getSkillMix(content, actor, skill, 0)).toEqual(types);
            seen.add(names.join());
        }
        expect(seen.size).toBeGreaterThan(10);
    });

    // Someone without any clothes on: those of higher levels are meant to be worn there.
    it.each([
        { level: 5, share: 0.4 },
        { level: rift.levels.highest, share: 0.5 },
    ])(
        'never take more than $share of a full health bar with one hit, at rift level $level',
        ({ level, share }) => {
            const least = Math.min(
                ...Object.values(content.bodies).map(({ maxHealth }) => maxHealth),
            );
            const world = createWorld();
            const cast = Object.values(content.buffs).flatMap((def) => {
                const { casts, castsOnDeath } = def as (typeof eliteBuffs)['rare'] & {
                    casts?: { skill: string };
                };
                return [casts?.skill ?? [], castsOnDeath ?? []].flat();
            });
            const casts = getCasts(places.drownedHarbour.monsters, level).flatMap(
                ({ melee, ranged }) => [...melee, ...ranged],
            );
            const living = new Set<string>([...casts, 'unhugged']);
            let checked = 0;
            for (const [kind, { team, skills }] of Object.entries(content.actors)) {
                if (team !== 'monsters' || !living.has(kind)) continue;
                const { title } = content.actors[kind as 'unhugged'] as { title?: string };
                const riftborn = level - 1;
                const buffs = title === undefined ? { rare: 1, riftborn } : { riftborn };
                const actor = spawnActor(world, content, kind, { x: 0, y: 0 }, { buffs });
                expect(getMaxHealth(content, actor)).toBe(actor.health);
                for (const skill of [...skills, ...cast]) {
                    const { values } = content.skills[skill as 'claw'] as {
                        values?: { damage?: number };
                    };
                    if (values?.damage === undefined) continue;
                    checked++;
                    expect(values.damage * getDamageDealt(content, actor)).toBeLessThan(
                        least * share,
                    );
                }
            }
            expect(checked).toBeGreaterThan(8);
        },
    );
});
