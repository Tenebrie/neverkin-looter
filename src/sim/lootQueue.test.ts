import { describe, expect, it } from 'vitest';
import type { AffixDef } from './affixes.ts';
import { getRarity, openFor } from './affixes.ts';
import type { Content } from './content.ts';
import { strictHost } from '../../tests/support/host.ts';
import { carveDungeon } from './dungeon.ts';
import type { Item, ItemDef } from './items.ts';
import { getItemWorth } from './itemWorth.ts';
import type { ItemRecipe, Queued } from './lootQueue.ts';
import { addToQueue, findRecipeProblem, takeFromQueue } from './lootQueue.ts';
import type { LootRank, LootTable } from './monsterDrops.ts';
import { createMonsterDrops, rollLoot } from './monsterDrops.ts';
import { createRng } from './rng.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, spawnActor } from './world.ts';

const item = (name: string, extra: Partial<ItemDef> = {}): ItemDef => ({
    ...{ name, icon: '', shape: ['#'], wornOn: 'head', drop: 1 },
    ...extra,
});
const affix = (kind: 'prefix' | 'suffix', family: string, more: Partial<AffixDef> = {}) => ({
    ...{ name: family, kind, family, rollsOn: { head: 'any' } as const },
    tiers: [{ level: 1, min: 1, max: 3 }],
    ...more,
});
const slot = (takes: string) => ({
    ...{ name: takes, label: takes, takes, at: { x: 0, y: 0 } },
    size: { width: 2, height: 2 },
});
const body = { slots: [slot('head'), slot('feet')], size: { width: 2, height: 4 } };
const stats = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] };

const table: LootTable = {
    ordinary: { sure: 1 },
    ranks: {},
    rarities: [
        {
            level: 1,
            weights: { common: 60, magic: 40, rare: 0, legendary: 0 },
            stepsUpTo: 'magic',
        },
    ],
    stepShare: 0.5,
    fromQueue: 0.75,
};
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: { ...stats, team: 'players', body },
        newcomer: {
            ...{ ...stats, team: 'players', body },
            firstLoot: [{ kind: 'gift' }, { kind: 'saddle' }],
        },
    },
    skills: {},
    items: {
        cap: item('Cap'),
        // Only ever comes from a queue here, so that it can be told apart.
        gift: item('Gift', { drop: 1e-9 }),
        later: item('Later', { drop: 1e-9, dropLevels: { from: 5 } }),
        boots: item('Boots', { wornOn: 'feet', drop: 1e-9 }),
        saddle: item('Saddle', { wornOn: 'back', drop: 1e-9 }),
        idol: item('Idol', { react: {}, inherent: ['own'] }),
        crown: item('Crown', { drop: 0 }),
        token: {
            ...item('Token', { wornOn: [], drop: 0 }),
            memento: { drop: 1, dropsFrom: 2, worth: 5 } as unknown as NonNullable<
                ItemDef['memento']
            >,
        },
    },
    affixes: {
        a: affix('prefix', 'a'),
        a2: affix('prefix', 'a'),
        b: affix('prefix', 'b'),
        c: affix('prefix', 'c'),
        x: affix('suffix', 'x'),
        y: affix('suffix', 'y'),
        late: affix('suffix', 'late', { tiers: [{ level: 4, min: 1, max: 3 }] }),
        shelved: affix('suffix', 'shelved', { shelved: true }),
        herOwn: affix('suffix', 'herOwn', { onlyFor: 'hero' }),
        quick: affix('prefix', 'speed', { rollsOn: { feet: 'any' }, guaranteed: true }),
        sole: affix('suffix', 'sole', { rollsOn: { feet: 'any' } }),
        turned: affix('prefix', 'turned', { alters: { tags: ['odd'] } }),
        onlyOdd: affix('suffix', 'onlyOdd', { rollsOn: { head: ['odd'] } }),
        own: affix('prefix', 'own', { rollsOn: {} }),
    },
    rareNames: { first: ['Grim'], second: { head: ['Lid'] } },
    trade: {
        worth: { base: 4, affix: { worst: 1.5, average: 1.75, best: 2 }, unique: 15 },
        early: 2,
        shops: {},
        fashion: { favouriteBonus: 0, floor: { shop: '', penalty: 0 } },
    },
    loot: table,
};
const ids = (...names: string[]) => names.map((id) => ({ id }));
const gifts = (count: number): ItemRecipe[] =>
    Array.from({ length: count }, () => ({ kind: 'gift' }));

/** What a rank drops for someone, many times over, each time with a queue like this. */
function rollMany(rank: LootRank, lootQueue: ItemRecipe[], { level = 1, times = 1000 } = {}) {
    const rng = createRng(3);
    return Array.from({ length: times }, () => {
        const owner: Queued = { lootQueue };
        const items = rollLoot(content, table, rank, level, rng, undefined, undefined, owner);
        return { items, left: owner.lootQueue?.length ?? 0 };
    });
}
const isGift = ({ kind }: Pick<Item, 'kind'>) => kind === 'gift';

describe('what a recipe can become', () => {
    const problem = (recipe: ItemRecipe, level = 1) =>
        findRecipeProblem(openFor(content, 'hero'), recipe, level);

    it.each<[string, ItemRecipe]>([
        ['something common', { kind: 'cap' }],
        ['an affix by its id', { kind: 'cap', affixes: ids('a') }],
        ['one of a family', { kind: 'cap', affixes: [{ family: 'a' }] }],
        ['a rare', { kind: 'cap', affixes: ids('a', 'b', 'x') }],
        ['a legendary', { kind: 'cap', affixes: ids('a', 'b', 'c', 'x', 'y') }],
        ['an affix that is only for the class', { kind: 'cap', affixes: ids('herOwn') }],
        [
            'one that goes on what another makes of it',
            { kind: 'cap', affixes: ids('onlyOdd', 'turned') },
        ],
        ['a unique with what it always has', { kind: 'idol', affixes: ids('x') }],
    ])('can be %s', (_, recipe) => {
        expect(problem(recipe)).toBeUndefined();
    });

    it.each<[string, ItemRecipe]>([
        ['There is no hat', { kind: 'hat' }],
        ["crown doesn't drop", { kind: 'crown' }],
        ["later doesn't drop at level 1", { kind: 'later' }],
        ["token doesn't drop at level 1", { kind: 'token' }],
        ["sole can't be on cap", { kind: 'cap', affixes: ids('sole') }],
        ["family speed can't be on cap", { kind: 'cap', affixes: [{ family: 'speed' }] }],
        ["late can't be on cap at level 1", { kind: 'cap', affixes: ids('late') }],
        ["shelved can't be on cap", { kind: 'cap', affixes: ids('shelved') }],
        ["onlyOdd can't be on cap", { kind: 'cap', affixes: ids('onlyOdd') }],
        ['two of the family a', { kind: 'cap', affixes: ids('a', 'a2') }],
        ['more than 1 of a kind', { kind: 'cap', affixes: ids('a', 'b') }],
        ['always has one of the family speed', { kind: 'boots', affixes: ids('sole') }],
    ])('says why not: %s', (why, recipe) => {
        expect(problem(recipe)).toContain(why);
    });

    it('goes by the class', () => {
        const recipe = { kind: 'cap', affixes: ids('herOwn') };
        expect(findRecipeProblem(openFor(content, 'mage'), recipe, 1)).toBeDefined();
    });

    it('goes by the level', () => {
        expect(problem({ kind: 'later' }, 5)).toBeUndefined();
        expect(problem({ kind: 'token' }, 2)).toBeUndefined();
        expect(problem({ kind: 'cap', affixes: ids('late') }, 4)).toBeUndefined();
    });
});

describe('taking something from a queue', () => {
    const take = (owner: Queued, level = 1, fits = () => true, seed = 1) =>
        takeFromQueue(owner, {
            ...{ content: openFor(content, 'hero'), level, rng: createRng(seed), fits },
        });

    it('gives exactly the affixes that it says, prefixes first, rolled at the level', () => {
        const affixes = [{ id: 'x' }, { family: 'a' }, { id: 'b' }];
        const made = Array.from({ length: 40 }, (_, seed) =>
            take({ lootQueue: [{ kind: 'cap', affixes }] }, 3, undefined, seed),
        );
        for (const one of made) {
            expect(one).toMatchObject({ kind: 'cap', level: 3, name: 'Grim Lid' });
            expect(one?.affixes?.map(({ id }) => id).slice(1)).toEqual(['b', 'x']);
        }
        const first = new Set(made.map((one) => one?.affixes?.[0]?.id));
        expect(first).toEqual(new Set(['a', 'a2']));
        expect(new Set(made.map((one) => one?.affixes?.[1]?.value))).toEqual(new Set([1, 2, 3]));
    });

    it('takes them in no order, and only one of several alike', () => {
        const twice = { kind: 'gift' };
        const firsts = new Set<string | undefined>();
        for (let seed = 0; seed < 20; seed++) {
            const owner: Queued = { lootQueue: [twice, twice, { kind: 'cap' }] };
            firsts.add(take(owner, 1, undefined, seed)?.kind);
            expect(owner.lootQueue).toHaveLength(2);
        }
        expect(firsts).toEqual(new Set(['gift', 'cap']));
    });

    it('leaves what can not drop yet, which never keeps the others back', () => {
        const waiting = [{ kind: 'later' }, { kind: 'goneFromTheGame' }];
        const owner: Queued = { lootQueue: [...waiting, { kind: 'gift' }] };
        expect(take(owner)?.kind).toBe('gift');
        expect(owner.lootQueue).toEqual(waiting);
        expect(take(owner)).toBeUndefined();
        expect(take(owner, 5)?.kind).toBe('later');
    });

    it('leaves what does not fit', () => {
        const owner: Queued = { lootQueue: gifts(1) };
        expect(take(owner, 1, () => false)).toBeUndefined();
        expect(owner.lootQueue).toHaveLength(1);
    });

    it('gives mementos and uniques too', () => {
        expect(take({ lootQueue: [{ kind: 'token' }] }, 2)).toEqual({ kind: 'token' });
        expect(take({ lootQueue: [{ kind: 'idol' }] })?.affixes).toMatchObject([{ id: 'own' }]);
    });
});

describe('putting something into a queue', () => {
    it('keeps what is there, and leaves out what someone can never wear', () => {
        const hero = spawnActor(createWorld(1), content, 'hero', { x: 0, y: 0 });
        expect(hero.lootQueue).toBeUndefined();
        addToQueue(content, hero, [{ kind: 'gift' }]);
        addToQueue(content, hero, [{ kind: 'saddle' }, { kind: 'token' }, { kind: 'later' }]);
        expect(hero.lootQueue?.map(({ kind }) => kind)).toEqual(['gift', 'token', 'later']);
    });

    it('happens at the start for whoever has first loot', () => {
        const actor = spawnActor(createWorld(1), content, 'newcomer', { x: 0, y: 0 });
        expect(actor.lootQueue).toEqual([{ kind: 'gift' }]);
    });
});

describe('drops for someone with a queue', () => {
    it('come from it as often as the table says, and are never more than usual', () => {
        const rolled = rollMany({ sure: 1 }, gifts(1), { times: 4000 });
        for (const { items, left } of rolled) {
            expect(items).toHaveLength(1);
            expect(left).toBe(items.some(isGift) ? 0 : 1);
        }
        const share = rolled.filter(({ items }) => items.some(isGift)).length / rolled.length;
        expect(Math.abs(share - 0.75)).toBeLessThan(0.03);
    });

    it('are exactly as before once it is empty, or if it never was one', () => {
        const ranks: LootRank[] = [
            { sure: 2, chance: 0.5 },
            {
                budget: {
                    worth: { 1: 40 },
                    first: { atLeast: 'common' },
                    most: { 1: 5 },
                    mementoShare: { 1: 0.3 },
                },
            },
        ];
        for (const rank of ranks) {
            const roll = (loot: LootTable, owner?: Queued) => {
                const rng = createRng(9);
                return Array.from({ length: 100 }, () =>
                    rollLoot(content, loot, rank, 3, rng, undefined, undefined, owner),
                );
            };
            const { fromQueue, ...without } = table;
            expect(fromQueue).toBeGreaterThan(0);
            const before = roll(without);
            expect(roll(table, { lootQueue: [] })).toEqual(before);
            expect(roll(table, {})).toEqual(before);
            expect(roll(table)).toEqual(before);
        }
    });

    it('never come from it in place of what is given, or of a unique', () => {
        const given = { affixes: { 1: 3 } };
        const ranks: LootRank[] = [
            { given: [given, { ...given, unique: 1 }] },
            {
                budget: {
                    worth: { 1: 1 },
                    first: { ...given, unique: 0.5 },
                    most: { 1: 1 },
                    mementoShare: {},
                },
            },
        ];
        for (const rank of ranks)
            for (const { items, left } of rollMany(rank, gifts(3), { times: 200 })) {
                expect(items.some(isGift)).toBe(false);
                expect(left).toBe(3);
            }
    });

    describe('by a budget', () => {
        const budget = (worth: number, atLeast: 'common' | 'magic' = 'common', most = 3) =>
            ({
                budget: {
                    worth: { 1: worth },
                    first: { atLeast },
                    most: { 1: most },
                    mementoShare: {},
                },
            }) satisfies LootRank;
        const rare = { kind: 'gift', affixes: ids('a', 'b', 'x') };

        it('leave what is worth too much where it is', () => {
            for (const { items, left } of rollMany(budget(6), [rare])) {
                expect(items.some(isGift)).toBe(false);
                expect(left).toBe(1);
            }
            expect(rollMany(budget(60), [rare]).some(({ left }) => left === 0)).toBe(true);
        });

        it('stay within it, and are no more things than without a queue', () => {
            const count = (all: ReturnType<typeof rollMany>) =>
                all.reduce((sum, { items }) => sum + items.length, 0) / all.length;
            const [queued, usual] = [gifts(9), []].map((queue) =>
                rollMany(budget(27, 'common', 9), queue, { times: 3000 }),
            );
            if (!queued || !usual) throw new Error('Nothing rolled');
            for (const { items } of queued)
                expect(
                    items.reduce((sum, one) => sum + getItemWorth(content, one), 0),
                ).toBeLessThanOrEqual(27 * 1.25);
            expect(queued.some(({ items }) => items.some(isGift))).toBe(true);
            expect(count(queued)).toBeLessThanOrEqual(count(usual) * 1.02);
        });

        it('begin with something as rare as promised', () => {
            for (const { items } of rollMany(budget(30, 'magic'), gifts(4)))
                expect(getRarity(items[0] ?? {})).not.toBe('common');
        });
    });

    it('come from the queue of whoever each is for, in a group', () => {
        const world = createWorld(1);
        const [first, second] = [0, 1].map(() =>
            spawnActor(world, content, 'hero', { x: 0, y: 0 }),
        );
        if (!first || !second) throw new Error('Nobody is here');
        const { dungeon } = carveDungeon(createRng(1), {
            ...{ cell: 2, path: 3, branches: 0, room: [6, 8], end: 8 },
        });
        world.rift = { dungeon, props: [], level: 1, openedAt: 0 };
        for (const actor of [first, second]) actor.position = { ...dungeon.entrance };
        first.lootQueue = gifts(3);
        second.lootQueue = [{ kind: 'boots' }, { kind: 'boots' }, { kind: 'boots' }];
        const dropped: { kind: string; owner: number | undefined }[] = [];
        const drops = createMonsterDrops(
            {
                ...content,
                loot: {
                    ...table,
                    fromQueue: 1,
                    ranks: { chest: { sure: 1 }, all: { sure: 1, each: true } },
                },
            },
            world,
            {
                drop(items, _position, owners) {
                    items.forEach((one, index) =>
                        dropped.push({
                            kind: typeof one === 'string' ? one : one.kind,
                            owner: typeof owners === 'object' ? owners[index] : owners,
                        }),
                    );
                    return [];
                },
            },
        );
        for (const name of ['chest', 'chest', 'all', 'chest', 'chest'])
            drops.give(name, dungeon.entrance);
        const kindsOf = (id: number) =>
            dropped.filter(({ owner }) => owner === id).map(({ kind }) => kind);
        expect(kindsOf(first.id)).toEqual(['gift', 'gift', 'gift']);
        expect(kindsOf(second.id)).toEqual(['boots', 'boots', 'boots']);
        expect([first.lootQueue, second.lootQueue]).toEqual([[], []]);
    });
});

describe('a queue', () => {
    const setup = () => {
        const world = createWorld(1);
        const simulation = createSimulation(content, world, strictHost);
        const join = () => spawnActor(world, content, 'newcomer', { x: 0, y: 0 });
        return { simulation, join };
    };

    it('goes with whoever leaves, and is not filled again when they are back', () => {
        const { simulation, join } = setup();
        for (const queue of [gifts(2), [], undefined]) {
            const actor = join();
            if (queue) actor.lootQueue = queue;
            else delete actor.lootQueue;
            const absence = simulation.removeActor(actor.id);
            if (!absence) throw new Error('Nobody left');
            const back = join();
            simulation.resume(back, absence);
            expect(back.lootQueue).toEqual(queue ?? []);
        }
    });

    it('ends when someone becomes another class, as it was for the last one', () => {
        const { simulation, join } = setup();
        const actor = join();
        simulation.changeKind(actor.id, 'hero');
        expect(actor.lootQueue).toBeUndefined();
    });
});
