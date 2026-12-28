import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Rarity } from './affixes.ts';
import { getRarity } from './affixes.ts';
import type { Content } from './content.ts';
import { carveDungeon } from './dungeon.ts';
import { spawnEntity } from './entities.ts';
import type { Item, ItemDef } from './items.ts';
import type { ItemDrop } from './loot.ts';
import { canPickUp } from './loot.ts';
import type { LootBudget, LootTable } from './monsterDrops.ts';
import { getItemWorth } from './itemWorth.ts';
import {
    createMonsterDrops,
    findFirstLevel,
    getItemLevel,
    rollItemLevel,
    getLootRank,
    getRarityWeights,
    rollLoot,
    takeTurns,
} from './monsterDrops.ts';
import { createRng } from './rng.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, Traits, Vec2 } from './world.ts';
import { createWorld, populateRoom, spawnActor } from './world.ts';

const usual = { common: 60, magic: 30, rare: 8, legendary: 2 };
const table: LootTable = {
    ordinary: { chance: 0.1 },
    ranks: {
        pack: { chance: 0.4, steps: 1 },
        leader: { sure: 1, chance: 0.4, steps: 2 },
        chief: { given: [{ affixes: { 1: 3 } }], sure: 1, steps: 2 },
        boss: {
            given: [{ affixes: { 1: 4 } }, { affixes: { 1: 5, 3: 6 }, unique: 0.25 }],
            each: true,
        },
        chest: { sure: 3, steps: 1, each: true },
    },
    rarities: [{ level: 1, weights: usual, stepsUpTo: 'rare' }],
    stepShare: 0.5,
};

const look = { icon: '', shape: ['#'] };
const item = (name: string, extra: Partial<ItemDef> = {}): ItemDef => ({
    ...look,
    name,
    wornOn: 'head',
    ...extra,
});
// Three of each kind, so that every rarity can roll in full.
const affix = (kind: 'prefix' | 'suffix', family: string) => ({
    name: family,
    kind,
    family,
    rollsOn: { head: 'any' } as const,
    tiers: [{ level: 1, min: 1, max: 3 }],
});
const body = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 };

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            ...body,
            team: 'players',
            skills: ['smite', 'call'],
            body: {
                slots: [{ name: 'head', label: 'Head', takes: 'head', at: { x: 0, y: 0 } }].map(
                    (slot) => ({ ...slot, size: { width: 2, height: 2 } }),
                ),
                size: { width: 2, height: 2 },
            },
        },
        // Has feet, and no head.
        footed: {
            ...body,
            team: 'players',
            skills: [],
            body: {
                slots: [
                    {
                        name: 'feet',
                        label: 'Feet',
                        takes: 'feet',
                        at: { x: 0, y: 0 },
                        size: { width: 2, height: 2 },
                    },
                ],
                size: { width: 2, height: 2 },
            },
        },
        mob: { ...body, team: 'monsters', skills: [] },
        chief: { ...body, team: 'monsters', skills: [], loot: 'chief' },
    },
    buffs: {
        pack: { loot: 'pack' },
        leader: { loot: 'leader' },
        boss: { loot: 'boss' },
        plain: {},
    },
    skills: {
        // Kills whatever is near.
        smite: {
            windup: 0,
            recovery: 0.1,
            moveFactor: 0,
            area: { range: 3, arc: Math.PI * 2 },
            hitsAllAround: true,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 1000);
            },
        },
        call: {
            windup: 0,
            recovery: 0.1,
            moveFactor: 0,
            area: { range: 1, arc: Math.PI * 2 },
            execute(ctx) {
                const { x, y } = ctx.user.position;
                ctx.summon('mob', { x: x + 1, y });
            },
        },
    },
    items: {
        cap: item('Cap', { drop: 1 }),
        hood: item('Hood', { drop: 3 }),
        // Never drops.
        crown: item('Crown'),
        // Uniques, which only drop as uniques.
        charm: item('Charm', { drop: 1, react: {}, shape: ['#', '#'] }),
        idol: item('Idol', { drop: 3, react: {} }),
        relic: item('Relic', { react: {} }),
    },
    affixes: {
        a: affix('prefix', 'a'),
        b: affix('prefix', 'b'),
        c: affix('prefix', 'c'),
        x: affix('suffix', 'x'),
        y: affix('suffix', 'y'),
        z: affix('suffix', 'z'),
    },
    rift: {
        portal: { kind: 'gate', position: { x: 10, y: 0 } },
        arrival: { x: 0, y: 0 },
        exit: 'gate',
        closeDelay: 1,
        generate(rng) {
            const { dungeon } = carveDungeon(rng, {
                cell: 2,
                path: 3,
                branches: 0,
                room: [6, 8],
                end: 8,
            });
            return {
                dungeon,
                props: [],
                monsters: [],
                boss: { kind: 'mob', position: { x: 0, y: 0 } },
            };
        },
    },
    entities: {
        gate: { reach: 1 },
        coffer: {
            reach: 2,
            interact(ctx) {
                ctx.dropLoot('chest');
                ctx.replaceWith('emptied');
            },
        },
        emptied: {},
    },
    loot: table,
};

const forced: LootTable = { ...table, ordinary: { sure: 1 } };
/** Only uniques, one from every monster. */
const uniquesOnly: LootTable = {
    ...table,
    ordinary: { given: [{ affixes: { 1: 5 }, unique: 1 }] },
};

/** Rolls many times, and counts what came out. */
function rollMany(rank: LootTable['ordinary'], times: number, seed = 7) {
    const rng = createRng(seed);
    const items: Omit<Item, 'id'>[] = [];
    let empty = 0;
    for (let index = 0; index < times; index++) {
        const rolled = rollLoot(content, table, rank, 1, rng);
        if (rolled.length === 0) empty++;
        items.push(...rolled);
    }
    const share = (rarity: Rarity) =>
        items.filter((one) => getRarity(one) === rarity).length / items.length;
    return { items, empty, share };
}

describe('what a monster drops', () => {
    it('drops one item as often as its chance says, at the weights of the rarities', () => {
        const { items, empty, share } = rollMany(table.ranks.pack!, 20000);
        expect(empty / 20000).toBeCloseTo(0.6, 1.5);
        expect(items.length + empty).toBe(20000);
        const weights = getRarityWeights(table, 1, 1);
        for (const rarity of ['common', 'magic', 'rare', 'legendary'] as const)
            expect(Math.abs(share(rarity) - weights[rarity] / 100)).toBeLessThan(0.025);
    });

    it('drops the kinds that drop, by their weights, and nothing else', () => {
        const { items } = rollMany({ sure: 1 }, 8000);
        const hoods = items.filter(({ kind }) => kind === 'hood').length / items.length;
        expect(hoods).toBeCloseTo(0.75, 1.5);
        expect(items.every(({ kind }) => kind === 'cap' || kind === 'hood')).toBe(true);
    });

    it('rolls ordinary monsters at the base weights', () => {
        const { items, empty, share } = rollMany(table.ordinary, 40000, 3);
        expect(empty / 40000).toBeCloseTo(0.9, 1.5);
        expect(Math.abs(share('common') - 0.6)).toBeLessThan(0.03);
        expect(Math.abs(share('magic') - 0.3)).toBeLessThan(0.03);
        expect(items.every(({ level }) => level === 1)).toBe(true);
    });

    it('moves half of common and magic up a rarity for each step, and leaves legendary be', () => {
        expect(getRarityWeights(table, 1)).toEqual(usual);
        expect(getRarityWeights(table, 1, 1)).toEqual({
            common: 30,
            magic: 45,
            rare: 23,
            legendary: 2,
        });
        expect(getRarityWeights(table, 1, 2)).toEqual({
            common: 15,
            magic: 37.5,
            rare: 45.5,
            legendary: 2,
        });
    });

    it('changes evenly between the levels that the table lists, and steps only as far as it says', () => {
        const only = (rarity: Rarity) => ({
            ...{ common: 0, magic: 0, rare: 0, legendary: 0 },
            [rarity]: 100,
        });
        const growing: LootTable = {
            ...table,
            rarities: [
                { level: 1, weights: only('common'), stepsUpTo: 'magic' },
                { level: 3, weights: only('common'), stepsUpTo: 'rare' },
                { level: 7, weights: only('magic'), stepsUpTo: 'rare' },
            ],
        };
        expect(getRarityWeights(growing, 2, 5).rare).toBe(0);
        expect(getRarityWeights(growing, 3, 5).rare).toBeGreaterThan(0);
        expect(getRarityWeights(growing, 4)).toMatchObject({ common: 75, magic: 25 });
        for (const level of [7, 20])
            expect(getRarityWeights(growing, level)).toEqual(only('magic'));
    });

    it('goes by the highest rank that its kind and buffs give', () => {
        const rank = (kind: string, buffs: string[]) =>
            getLootRank(
                content,
                table,
                kind,
                Object.fromEntries(
                    buffs.map((buff) => [buff, { stacks: 1, ticksLeft: 1, source: 0 }]),
                ),
            );
        expect(rank('mob', [])).toBe(table.ordinary);
        expect(rank('mob', ['plain'])).toBe(table.ordinary);
        expect(rank('mob', ['pack'])).toBe(table.ranks.pack);
        expect(rank('mob', ['pack', 'leader'])).toBe(table.ranks.leader);
        expect(rank('chief', ['leader'])).toBe(table.ranks.chief);
    });

    it('gives a leader one for sure and sometimes a second', () => {
        const rng = createRng(11);
        const counts = Array.from(
            { length: 4000 },
            () => rollLoot(content, table, table.ranks.leader!, 1, rng).length,
        );
        expect(Math.min(...counts)).toBe(1);
        expect(Math.max(...counts)).toBe(2);
        expect(counts.filter((count) => count === 2).length / 4000).toBeCloseTo(0.4, 1.5);
    });

    it('gives a chief two, the first of them rare', () => {
        const rng = createRng(5);
        for (let index = 0; index < 500; index++) {
            const items = rollLoot(content, table, table.ranks.chief!, 1, rng);
            expect(items).toHaveLength(2);
            expect(getRarity(items[0]!)).toBe('rare');
        }
    });

    it('gives a boss a rare and a legendary, which gets its sixth affix at a higher level, or a unique', () => {
        const rng = createRng(9);
        const uniques: Omit<Item, 'id'>[] = [];
        for (let index = 0; index < 4000; index++) {
            const items = rollLoot(content, table, table.ranks.boss!, 3, rng);
            expect(items.map(getRarity)).toEqual(['rare', 'legendary']);
            const [rare, legendary] = items as [Omit<Item, 'id'>, Omit<Item, 'id'>];
            expect(['cap', 'hood']).toContain(rare.kind);
            if (legendary.kind === 'charm' || legendary.kind === 'idol') {
                uniques.push(legendary);
                continue;
            }
            const kinds = (legendary.affixes ?? []).map(({ id }) => content.affixes?.[id]?.kind);
            expect(kinds.filter((kind) => kind === 'prefix')).toHaveLength(3);
            expect(kinds.filter((kind) => kind === 'suffix')).toHaveLength(3);
        }
        expect(uniques.length / 4000).toBeCloseTo(0.25, 1.5);
        const idols = uniques.filter(({ kind }) => kind === 'idol').length / uniques.length;
        expect(Math.abs(idols - 0.75)).toBeLessThan(0.05);
        // As many as any other that drops there.
        expect(new Set(uniques.map(({ affixes = [] }) => affixes.length))).toEqual(new Set([6]));
        const early = rollLoot(content, table, table.ranks.boss!, 1, rng)[1];
        expect(early?.affixes).toHaveLength(5);
    });

    it.each(['ordinary', 'pack', 'leader', 'boss'])(
        'gives as much on average for a unit of 1 as for one of 12 (%s)',
        (name) => {
            const rank = table.ranks[name] ?? table.ordinary;
            const rng = createRng(17);
            const times = 6000;
            const countFor = (size: number) => {
                const counts: Partial<Record<Rarity, number>> = {};
                for (let index = 0; index < times * size; index++) {
                    const part = { share: 1 / size, isLast: index % size === size - 1 };
                    for (const one of rollLoot(content, table, rank, 1, rng, part))
                        counts[getRarity(one)] = (counts[getRarity(one)] ?? 0) + 1;
                }
                return counts;
            };
            const [one, twelve] = [countFor(1), countFor(12)];
            for (const rarity of ['common', 'magic', 'rare', 'legendary'] as const) {
                const difference = (one[rarity] ?? 0) - (twelve[rarity] ?? 0);
                expect(Math.abs(difference) / times, rarity).toBeLessThan(0.03);
            }
        },
    );

    describe('for someone who can only wear caps', () => {
        const canWear = ({ name }: ItemDef) => name === 'Cap' || name === 'Charm';
        const roll = (rank: LootTable['ordinary'], times: number) => {
            const rng = createRng(21);
            return Array.from({ length: times }, () =>
                rollLoot(content, table, rank, 1, rng, undefined, canWear),
            ).flat();
        };

        it('rolls once more what drops by chance, so that the rest is rarer', () => {
            // Three in four are hoods, and so nine in sixteen are after a second try.
            const items = roll({ chance: 1 }, 12000);
            expect(items).toHaveLength(12000);
            const hoods = items.filter(({ kind }) => kind === 'hood').length / items.length;
            expect(Math.abs(hoods - 9 / 16)).toBeLessThan(0.02);
        });

        it('keeps the rarity that was rolled', () => {
            const items = roll({ chance: 1, steps: 1 }, 12000);
            const weights = getRarityWeights(table, 1, 1);
            for (const rarity of ['common', 'magic', 'rare', 'legendary'] as const) {
                const share = items.filter((one) => getRarity(one) === rarity).length / 12000;
                expect(Math.abs(share - weights[rarity] / 100)).toBeLessThan(0.02);
            }
        });

        it('gives nothing else for sure, uniques included', () => {
            for (const rank of [table.ranks.boss!, table.ranks.chest!, uniquesOnly.ordinary]) {
                const kinds = new Set(roll(rank, 500).map(({ kind }) => kind));
                for (const kind of kinds) expect(['cap', 'charm']).toContain(kind);
            }
        });
    });

    it('rolls at the level of the rift, from 1 to 10', () => {
        expect(getItemLevel({ level: 4 })).toBe(4);
        expect(getItemLevel({})).toBe(1);
        expect(getItemLevel({ level: 0 })).toBe(1);
        expect(getItemLevel({ level: 15 })).toBe(10);
    });
});

describe('items of a higher level than usual', () => {
    const higherLevels = [0.3, 0.1];
    const shareOf = (levels: readonly number[], level: number) =>
        levels.filter((one) => one === level).length / levels.length;

    it('are one or two levels higher as often as the table says, but never above 10', () => {
        const rng = createRng(3);
        const rollAt = (level: number) =>
            Array.from({ length: 4000 }, () => rollItemLevel({ higherLevels }, level, rng));
        const levels = rollAt(4);
        for (const [level, share] of [
            [4, 0.6],
            [5, 0.3],
            [6, 0.1],
        ] as const)
            expect(shareOf(levels, level)).toBeCloseTo(share, 1);
        expect(new Set(rollAt(9))).toEqual(new Set([9, 10]));
        expect(new Set(rollAt(10))).toEqual(new Set([10]));
        expect(rollItemLevel({}, 4, rng)).toBe(4);
        // Tools measure levels beyond the highest.
        expect(rollItemLevel({ higherLevels: [1] }, 30, rng)).toBe(30);
    });

    it('drop as what takes over there, before its level', () => {
        const items = {
            stick: { ...item('Stick', { drop: 1 }), dropLevels: { from: 1, to: 5 } },
            staff: { ...item('Staff', { drop: 1 }), dropLevels: { from: 6 } },
        };
        const rollAt = (level: number) =>
            Array.from({ length: 300 }, (_, seed) =>
                rollLoot(
                    ...[{ ...content, items }, { ...table, higherLevels }, { sure: 1 }, level],
                    createRng(seed),
                ),
            ).flat();
        const kindsAt = (level: number) => new Set(rollAt(level).map(({ kind }) => kind));
        expect(kindsAt(3)).toEqual(new Set(['stick']));
        expect(kindsAt(4)).toEqual(new Set(['stick', 'staff']));
        expect(kindsAt(6)).toEqual(new Set(['staff']));
        for (const { kind, level = 1 } of rollAt(4)) expect(kind === 'staff').toBe(level >= 6);
    });
});

/** Common ones are worth 10, and every affix doubles that at least. */
const trade: Content['trade'] = {
    worth: { base: 10, affix: { worst: 2, average: 2.5, best: 3 }, unique: 0 },
    shops: {},
};
const memento = (worth: number, dropsFrom = 1): ItemDef => ({
    ...item('Token', { wornOn: [] }),
    memento: { worth, dropsFrom, stack: 5, drop: 1, sound: 'gain', picks: 'item', plan: () => [] },
});
const valued: Content = {
    ...content,
    trade,
    items: { ...content.items, token: memento(5), jewel: memento(200), seal: memento(5, 3) },
};
const budget: LootBudget = {
    worth: { 1: 100, 5: 300 },
    first: { atLeast: 'common' },
    most: { 1: 4 },
    mementoShare: { 1: 0.5 },
};
const MEMENTOS = ['token', 'jewel', 'seal'];

describe('what drops by a budget', () => {
    const rollEach = (changes: Partial<LootBudget> = {}, level = 1, times = 1000) => {
        const rng = createRng(4);
        const rank = { budget: { ...budget, ...changes } };
        return Array.from({ length: times }, () => rollLoot(valued, table, rank, level, rng));
    };
    const sum = (items: readonly Omit<Item, 'id'>[]) =>
        items.reduce((total, one) => total + getItemWorth(valued, one), 0);

    it('is worth a quarter more than it at most, and as many things as it says', () => {
        for (const [level, most] of [
            [1, 100],
            [5, 300],
        ] as const) {
            const drops = rollEach({}, level);
            expect(Math.max(...drops.map(sum))).toBeLessThanOrEqual(most * 1.25);
            const counts = new Set(drops.map(({ length }) => length));
            expect([...counts].sort()).toEqual([1, 2, 3, 4]);
        }
    });

    it('starts with an item of some rarity at least, even where it fits nothing', () => {
        const rarities = (changes: Partial<LootBudget>) =>
            new Set(rollEach(changes).map(([first]) => first && getRarity(first)));
        expect(rarities({})).toContain('common');
        expect(rarities({ first: { atLeast: 'magic' } })).not.toContain('common');
        const poor = rollEach({ worth: { 1: 1 }, first: { atLeast: 'rare' } });
        for (const items of poor) expect(items.map(getRarity)).toEqual(['rare']);
    });

    it('gives what is given first, whatever it is worth, and mementos if any of it is left', () => {
        const given = { first: { affixes: { 1: 3 } }, mementoShare: { 1: 1 } };
        for (const [first, ...rest] of rollEach({ ...given, worth: { 1: 1 } })) {
            expect(first?.affixes).toHaveLength(3);
            expect(rest).toEqual([]);
        }
        const rest = rollEach({ ...given, worth: { 1: 200 } }).flatMap(([, ...others]) => others);
        expect(rest.length).toBeGreaterThan(0);
        // The jewel never fits, and the seal comes later.
        expect(new Set(rest.map(({ kind }) => kind))).toEqual(new Set(['token']));
    });

    it('has mementos from the level that they say', () => {
        const kindsAt = (level: number) =>
            new Set(
                rollEach({}, level)
                    .flat()
                    .map(({ kind }) => kind)
                    .filter((kind) => MEMENTOS.includes(kind)),
            );
        expect(kindsAt(2)).toEqual(new Set(['token']));
        expect(kindsAt(3)).toEqual(new Set(['token', 'seal']));
        expect(kindsAt(5)).toEqual(new Set(MEMENTOS));
    });

    it('comes from the last of a unit', () => {
        const roll = (isLast: boolean) =>
            rollLoot(valued, table, { budget }, 1, createRng(1), { share: 0.2, isLast });
        expect(roll(false)).toEqual([]);
        expect(roll(true)).not.toEqual([]);
    });

    it('needs to know what things are worth', () => {
        expect(() => rollLoot(content, table, { budget }, 1, createRng(1))).toThrow('worth');
    });
});

it('knows from which level on a rarity drops by the way', () => {
    const only = (weights: Partial<Record<Rarity, number>>) => ({
        ...{ common: 0, magic: 0, rare: 0, legendary: 0 },
        ...weights,
    });
    const growing: LootTable = {
        ...table,
        rarities: [
            { level: 1, weights: only({ common: 1 }), stepsUpTo: 'magic' },
            { level: 4, weights: only({ common: 1, magic: 1 }), stepsUpTo: 'rare' },
        ],
    };
    const levels = (['common', 'magic', 'rare', 'legendary'] as const).map((rarity) =>
        findFirstLevel(growing, rarity),
    );
    // Magic and rare ones come from steps up.
    expect(levels).toEqual([1, 1, 4, undefined]);
});

describe('whom drops are for', () => {
    it('goes round the players, whoever killed', () => {
        let turns: number[] = [];
        const owners: (number | undefined)[] = [];
        for (const count of [1, 1, 2, 1]) {
            const next = takeTurns(turns, [1, 2], [1, 2], count);
            owners.push(...next.owners);
            turns = next.turns;
        }
        expect(owners).toEqual([1, 2, 1, 2, 1]);
    });

    it('skips those who aren’t there, and those who left lose their turn', () => {
        // 2 is in the town and keeps their place, 3 has left the game.
        expect(takeTurns([2, 3, 1], [1, 2], [1], 2)).toEqual({ owners: [1, 1], turns: [2, 1] });
        // A newcomer goes last.
        expect(takeTurns([2, 1], [1, 2, 4], [1, 2, 4], 3).owners).toEqual([2, 1, 4]);
        expect(takeTurns([], [], [], 1).owners).toEqual([undefined]);
    });
});

describe('drops in play', () => {
    function setup(
        players = 1,
        loot: LootTable = forced,
        items = content.items ?? {},
        trade?: Content['trade'],
    ) {
        const world = createWorld(3);
        const played = { ...content, loot, items, ...(trade && { trade }) };
        populateRoom(world, played);
        const simulation = createSimulation(played, world, strictHost);
        const heroes = Array.from({ length: players }, (_, index) =>
            spawnActor(world, played, 'hero', { x: index * 20, y: 0 }),
        );
        const use = async (hero: Actor, skill: number) => {
            await simulation.step(
                new Map([[hero.id, { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 }, skill }]]),
            );
            for (let tick = 0; tick < 10; tick++) await simulation.step(new Map());
        };
        const interact = (...actors: Actor[]) => {
            const still = { x: 0, y: 0 };
            const input = { move: still, aim: still, interact: true as const };
            return simulation.step(new Map(actors.map(({ id }) => [id, input])));
        };
        const openRift = () => {
            const rng = createRng(1);
            const plan = played.rift!.generate(rng, players);
            world.rift = { dungeon: plan.dungeon, props: [], level: 4, openedAt: 0 };
            return plan.dungeon.entrance;
        };
        const kill = async (hero: Actor, kind: string, at: Vec2, traits?: Traits) => {
            hero.position = { ...at };
            spawnActor(world, played, kind, { x: at.x + 1, y: at.y }, traits);
            await use(hero, 0);
        };
        /** Picks up what lies there, from where it is, and says what happened. */
        const pickUp = async (hero: Actor, drop: ItemDrop | undefined) => {
            hero.position = { ...(drop?.position ?? hero.position) };
            const item = { type: 'pickUp', drop: drop?.id ?? 0 } as const;
            const still = { x: 0, y: 0 };
            return simulation.step(new Map([[hero.id, { move: still, aim: still, item }]]));
        };
        return { world, heroes, use, openRift, kill, pickUp, interact };
    }

    it('drops a rolled item where a monster dies in the rift, for whoever is there', async () => {
        const { world, heroes, openRift, kill } = setup();
        const [hero] = heroes as [Actor];
        const entrance = openRift();
        await kill(hero, 'mob', entrance);
        expect(world.drops).toHaveLength(1);
        const [drop] = world.drops;
        expect(drop?.item.level).toBe(4);
        expect(drop?.owner).toBe(hero.id);
        expect(canPickUp(drop!, hero, world.tick)).toBe(true);
    });

    it('rolls tiers of affixes by the odds of the difficulty, from monsters and chests', () => {
        const tiers = [1, 2, 3, 4, 5].map((value) => ({ level: 1, min: value, max: value }));
        const sharp = { ...affix('prefix', 'sharp'), tiers };
        const { rift } = content;
        if (!rift) throw new Error('No rift');
        const difficulties = {
            worst: { name: 'Worst', text: '', tierOdds: [1, 0, 0, 0, 0] },
            best: { name: 'Best', text: '', tierOdds: [0, 0, 0, 0, 1] },
        } as const;
        const always: LootTable = { ...forced, ordinary: { given: [{ affixes: { 1: 1 } }] } };
        const played = { ...content, affixes: { sharp }, loot: always };
        for (const [difficulty, value] of [
            [undefined, 1],
            ['worst', 1],
            ['best', 5],
        ] as const) {
            const world = createWorld(3);
            const { dungeon } = rift.generate(createRng(1), 1);
            world.rift = {
                ...{ dungeon, props: [], level: 4, openedAt: 0 },
                ...(difficulty && { difficulty }),
            };
            const dropped: Omit<Item, 'id'>[] = [];
            const drops = createMonsterDrops(
                { ...played, rift: { ...rift, difficulties } },
                world,
                {
                    drop(items) {
                        dropped.push(...(items as Omit<Item, 'id'>[]));
                        return [];
                    },
                },
            );
            const hero = spawnActor(world, played, 'hero', dungeon.entrance);
            const mob = spawnActor(world, played, 'mob', dungeon.entrance);
            drops.died(mob, mob.buffs);
            drops.give('chest', hero.position);
            expect(dropped.length).toBeGreaterThan(1);
            const values = dropped.flatMap(({ affixes = [] }) => affixes.map((one) => one.value));
            expect(values.length).toBeGreaterThan(0);
            expect(new Set(values)).toEqual(new Set([value]));
        }
    });

    it('drops in turn for two players in the rift, whoever killed', async () => {
        const { world, heroes, openRift, kill } = setup(2);
        const [first, second] = heroes as [Actor, Actor];
        const entrance = openRift();
        second.position = { ...entrance };
        for (let index = 0; index < 4; index++) await kill(first, 'mob', entrance);
        await kill(second, 'chief', entrance);
        expect(world.drops.map(({ owner }) => owner)).toEqual([
            first.id,
            second.id,
            first.id,
            second.id,
            first.id,
            second.id,
        ]);
    });

    it('drops what a unit gives for sure from its last member only', async () => {
        const { world, heroes, openRift, kill } = setup();
        const [hero] = heroes as [Actor];
        const entrance = openRift();
        const unit = { id: 99, size: 3 };
        // Someone of another unit makes no difference.
        spawnActor(world, content, 'mob', { x: entrance.x, y: entrance.y + 8 });
        const far = { x: entrance.x, y: entrance.y + 9 };
        const others = [0, 1].map(() => spawnActor(world, content, 'mob', far, { unit }));
        await kill(hero, 'mob', entrance, { unit });
        expect(world.drops).toHaveLength(0);
        others[0]!.health = 0;
        others[1]!.position = { x: entrance.x + 1, y: entrance.y };
        await kill(hero, 'mob', entrance, { unit: { id: 100, size: 2 } });
        // The last of the first unit, and the only one there was of the second.
        expect(world.drops).toHaveLength(2);
    });

    it('drops what a boss gives for each player in the rift, and nobody else', async () => {
        const { world, heroes, openRift, kill } = setup(3);
        const [first, second, inTown] = heroes as [Actor, Actor, Actor];
        const entrance = openRift();
        second.position = { x: entrance.x, y: entrance.y + 4 };
        await kill(first, 'mob', entrance, { buffs: { boss: 1 } });
        for (const { id } of [first, second]) {
            const theirs = world.drops.filter(({ owner }) => owner === id);
            expect(theirs.map(({ item }) => getRarity(item))).toEqual(['rare', 'legendary']);
        }
        expect(world.drops).toHaveLength(4);
        expect(world.drops.some(({ owner }) => owner === inTown.id)).toBe(false);
    });

    it('gives each player for sure what their own body can wear', async () => {
        const loot = { ...table, ordinary: { sure: 1 } };
        const { world, heroes, openRift, kill } = setup(2, loot, {
            ...content.items,
            socks: item('Socks', { wornOn: 'feet', drop: 1 }),
        });
        const [first, second] = heroes as [Actor, Actor];
        second.kind = 'footed';
        const entrance = openRift();
        second.position = { x: entrance.x, y: entrance.y + 4 };
        for (let index = 0; index < 4; index++) await kill(first, 'mob', entrance);
        await kill(first, 'mob', entrance, { buffs: { boss: 1 } });
        const kindsOf = ({ id }: Actor) =>
            world.drops.filter(({ owner }) => owner === id).map(({ item }) => item.kind);
        expect(kindsOf(first)).toHaveLength(4);
        expect(kindsOf(first)).not.toContain('socks');
        expect(kindsOf(second)).toEqual(['socks', 'socks', 'socks', 'socks']);
    });

    it('goes round the players with all that a budget gives, each of whom can wear the first', async () => {
        const rank = { budget: { ...budget, mementoShare: {} } };
        const { world, heroes, openRift, kill } = setup(
            2,
            { ...table, ordinary: rank },
            { ...content.items, socks: item('Socks', { wornOn: 'feet', drop: 1 }) },
            trade,
        );
        const [first, second] = heroes as [Actor, Actor];
        second.kind = 'footed';
        const entrance = openRift();
        second.position = { x: entrance.x, y: entrance.y + 4 };
        for (let index = 0; index < 12; index++) {
            const before = world.drops.length;
            const [next] = world.lootTurns ?? [first.id];
            await kill(first, 'mob', entrance);
            const dropped = world.drops.slice(before);
            const owners = dropped.map(({ owner }) => owner);
            const other = next === first.id ? second.id : first.id;
            expect(owners).toEqual(owners.map((_, nth) => (nth % 2 === 0 ? next : other)));
            expect(dropped[0]?.item.kind === 'socks').toBe(next === second.id);
        }
    });

    it('opens a chest once, for each player in the rift', async () => {
        const { world, heroes, openRift, interact } = setup(3);
        const [first, second, inTown] = heroes as [Actor, Actor, Actor];
        const entrance = openRift();
        spawnEntity(world, { kind: 'coffer', position: { ...entrance } });
        first.position = { x: entrance.x + 1, y: entrance.y };
        second.position = { x: entrance.x - 1, y: entrance.y };
        // Both at once, and once more.
        await interact(first, second);
        await interact(first);
        expect(world.drops).toHaveLength(6);
        for (const { id } of [first, second])
            expect(world.drops.filter(({ owner }) => owner === id)).toHaveLength(3);
        expect(world.drops.some(({ owner }) => owner === inTown.id)).toBe(false);
        expect(world.drops.every(({ item }) => item.level === 4)).toBe(true);
        expect(world.plainEntities.map(({ kind }) => kind)).toEqual(['emptied']);
        // It takes nobody's turn.
        expect(world.lootTurns).toBeUndefined();
    });

    it('drops an unknown unique unidentified, and picking it up reveals it for good', async () => {
        const { world, heroes, openRift, kill, pickUp } = setup(1, uniquesOnly);
        const [hero] = heroes as [Actor];
        const entrance = openRift();
        // Until the first idol is found, idols drop unidentified.
        for (let index = 0; index < 8 && world.drops.length < 2; index++) {
            await kill(hero, 'mob', entrance);
            world.drops = world.drops.filter(({ item }) => item.kind === 'idol');
        }
        const [found, other] = world.drops;
        expect(found?.unidentified).toEqual({ shape: ['#'] });
        expect(other?.unidentified).toEqual({ shape: ['#'] });
        expect(world.discovered).toBeUndefined();

        const events = await pickUp(hero, found);
        expect(Object.values(hero.inventory?.worn ?? {})).toContain(found?.item);
        expect(world.discovered).toEqual(['idol']);
        expect(events).toContainEqual({
            type: 'discovery',
            actor: hero.id,
            kind: 'idol',
            position: hero.position,
        });
        // What else of its kind lies there shows what it is, and those that drop later too.
        expect(world.drops).toEqual([{ ...other, unidentified: undefined }]);
        expect(world.drops[0]).not.toHaveProperty('unidentified');
        world.drops = [];
        for (let index = 0; index < 8 && world.drops.length === 0; index++) {
            await kill(hero, 'mob', entrance);
            world.drops = world.drops.filter(({ item }) => item.kind === 'idol');
        }
        expect(world.drops[0]?.unidentified).toBeUndefined();
        // Found again, it is no news.
        const again = await pickUp(hero, world.drops[0]);
        expect(again.some(({ type }) => type === 'discovery')).toBe(false);
        expect(world.discovered).toEqual(['idol']);
    });

    it('shares what one player discovers with the other, whose drops come identified', async () => {
        const { world, heroes, openRift, kill, pickUp } = setup(2, uniquesOnly);
        const [first, second] = heroes as [Actor, Actor];
        const entrance = openRift();
        second.position = { x: entrance.x, y: entrance.y + 4 };
        await kill(first, 'mob', entrance);
        const [mine] = world.drops;
        expect(mine?.owner).toBe(first.id);
        expect(mine?.unidentified).toBeDefined();
        await pickUp(first, mine);
        expect(world.discovered).toEqual([mine?.item.kind]);

        // Kills until the next one of that kind drops, which goes to the other player.
        for (let index = 0; index < 60; index++) {
            await kill(first, 'mob', entrance);
            const theirs = world.drops.find(
                ({ owner, item }) => owner === second.id && item.kind === mine?.item.kind,
            );
            if (!theirs) continue;
            expect(theirs.unidentified).toBeUndefined();
            return;
        }
        throw new Error('Nothing of the kind dropped for the other player');
    });

    it('drops nothing from monsters that die in the town, or that were summoned', async () => {
        const { world, heroes, openRift, kill, use } = setup();
        const [hero] = heroes as [Actor];
        const entrance = openRift();
        await kill(hero, 'mob', { x: 0, y: 0 });
        expect(world.actors.filter(({ kind }) => kind === 'mob')).toHaveLength(0);
        expect(world.drops).toHaveLength(0);

        hero.position = { ...entrance };
        await use(hero, 1);
        expect(world.actors.find(({ kind }) => kind === 'mob')?.summoned).toBe(true);
        await use(hero, 0);
        expect(world.actors.filter(({ kind }) => kind === 'mob')).toHaveLength(0);
        expect(world.drops).toHaveLength(0);
    });
});
