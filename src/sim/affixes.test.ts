import { describe, expect, it, vi } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { describeAffix } from '../client/statText.ts';
import type { AffixDef, TierOdds } from './affixes.ts';
import {
    defineAffix,
    forgetTransientStates,
    getAffixDef,
    getItemName,
    getRarity,
    canRollOn,
    findTier,
    listAffixesFor,
    listTiers,
    rollValue,
    describeRollsOn,
    isUnique,
    rollItem,
    TIER_ODDS,
} from './affixes.ts';
import type { Content } from './content.ts';
import type { Item, ItemDef, SlotDef } from './items.ts';
import { getItemTags } from './itemTags.ts';
import { getPowerFactor } from './powerCurve.ts';
import { createRng } from './rng.ts';
import { createSimulation } from './simulation.ts';
import type { Points } from './statPoints.ts';
import { getIncrease, getStats, isHolding } from './stats.ts';
import type { WeaponDef } from './weapons.ts';
import type { Actor, World } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const slot = (name: string, takes: string): SlotDef => ({
    name,
    label: name,
    takes,
    at: { x: 0, y: 0 },
    size: { width: 2, height: 2 },
});
const item = (wornOn: string) => ({ name: wornOn, wornOn, shape: ['#'], icon: '' });

type Counted = { hits: number };

/** Fixed test affixes, so that live numbers can change without these tests. */
const affixes: Record<string, AffixDef> = {
    sharp: defineAffix({
        name: 'Sharp',
        kind: 'prefix',
        family: 'edge',
        rollsOn: { hands: 'any' },
        tiers: [
            { level: 1, min: 2, max: 4 },
            { level: 5, min: 10, max: 12 },
        ],
        stats: (value) => ({ attackDamage: value }),
    }),
    heavy: defineAffix({
        name: 'Heavy',
        kind: 'prefix',
        family: 'edge',
        rollsOn: { hands: 'any' },
        tiers: [{ level: 1, min: 1, max: 1 }],
        stats: () => ({ attackDamage: 1, armor: 1 }),
    }),
    tough: defineAffix({
        name: 'Tough',
        kind: 'prefix',
        family: 'plate',
        rollsOn: { hands: 'any', feet: 'any' },
        tiers: [{ level: 1, min: 3, max: 6 }],
        stats: (value) => ({ armor: value }),
    }),
    swift: defineAffix({
        name: 'Swift',
        kind: 'prefix',
        family: 'run',
        rollsOn: { feet: 'any' },
        guaranteed: true,
        tiers: [{ level: 1, min: 10, max: 10 }],
        stats: (value) => ({ movementSpeed: value / 100 }),
    }),
    hasty: defineAffix({
        name: 'Hasty',
        kind: 'prefix',
        family: 'run',
        rollsOn: { feet: 'any' },
        guaranteed: true,
        tiers: [{ level: 1, min: 5, max: 5 }],
        stats: (value) => ({ movementSpeed: value / 100, haste: 5 }),
    }),
    // Only from level 3, so that it can't roll below.
    deep: defineAffix({
        name: 'Deep',
        kind: 'prefix',
        family: 'deep',
        rollsOn: { hands: 'any', feet: 'any' },
        tiers: [{ level: 3, min: 1, max: 1 }],
        stats: () => ({ health: 1 }),
    }),
    ofNerve: defineAffix({
        name: 'of Nerve',
        kind: 'suffix',
        family: 'nerve',
        rollsOn: { hands: 'any', feet: 'any' },
        tiers: [{ level: 1, min: 20, max: 20 }],
        when: {
            text: 'Below half health',
            holds: ({ isOnLowHealth }) => isOnLowHealth,
            stats: (value) => ({ might: value }),
        },
    }),
    ofStanding: defineAffix({
        name: 'of Standing',
        kind: 'suffix',
        family: 'standing',
        rollsOn: { hands: 'any', feet: 'any' },
        tiers: [{ level: 1, min: 8, max: 8 }],
        when: {
            text: 'Standing',
            holds: ({ isStationary }) => isStationary,
            stats: (value) => ({ armor: value }),
        },
    }),
    ofFury: defineAffix({
        name: 'of Fury',
        kind: 'suffix',
        family: 'fury',
        rollsOn: { hands: 'any', feet: 'any' },
        tiers: [{ level: 1, min: 20, max: 20 }],
        stats: (value) => ({ moreDamage: value / 100 }),
    }),
    ofCounting: defineAffix<Counted>({
        name: 'of Counting',
        kind: 'suffix',
        family: 'counting',
        rollsOn: { hands: 'any' },
        tiers: [{ level: 1, min: 1, max: 1 }],
        state: { hits: 0 },
        transient: true,
        stats: (value, { hits }) => ({ armor: value * hits }),
        react: {
            hit(ctx) {
                ctx.state.hits++;
            },
        },
    }),
};

const content: Content = {
    words: { lowHealth: 0.5, stationary: 1, recently: 4 },
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            team: 'players',
            radius: 0.5,
            moveSpeed: 5,
            acceleration: 1000,
            maxHealth: 100,
            skills: ['poke'],
            dodge: 'roll',
            body: {
                slots: [slot('hands', 'hands'), slot('feet', 'feet'), slot('ring', 'ring')],
                size: { width: 4, height: 4 },
            },
        },
        dummy: {
            team: 'monsters',
            radius: 0.5,
            moveSpeed: 0,
            acceleration: 0,
            maxHealth: 10_000,
            skills: [],
        },
    },
    skills: {
        poke: {
            windup: 0,
            recovery: 0.1,
            moveFactor: 0,
            area: { range: 3, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 1);
            },
        },
        roll: {
            windup: 0,
            recovery: 0.2,
            cooldown: 1,
            moveFactor: 1,
            area: { range: 0, arc: 0 },
            execute() {},
        },
    },
    items: {
        gloves: item('hands'),
        boots: item('feet'),
        ring: { ...item('ring'), react: {} },
    },
    affixes,
    rareNames: { first: ['Brine'], second: { hands: ['Grasp'] } },
};

let nextId = 100;
const make = (kind: string, rolled: Partial<Item> = {}): Item => ({
    id: nextId++,
    kind,
    ...rolled,
});

const wearing = (worn: Record<string, Item>): Actor => {
    const world = createWorld();
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.inventory = { bag: [], worn };
    hero.health = 100;
    return hero;
};

const affix = (kind: 'prefix' | 'suffix') => ({
    name: kind,
    kind,
    rollsOn: { hands: 'any' } as const,
    tiers: [{ level: 1, min: 8, max: 8 }],
});

describe('rarity', () => {
    it('comes from the number of affixes, and a unique is one with an effect', () => {
        const withCount = (count: number) =>
            getRarity({
                affixes: Array.from({ length: count }, () => ({ id: 'sharp', value: 1 })),
            });
        expect([0, 1, 2, 3, 4, 5, 6].map(withCount)).toEqual([
            'common',
            'magic',
            'magic',
            'rare',
            'rare',
            'legendary',
            'legendary',
        ]);
        expect(getRarity({})).toBe('common');
        expect(isUnique({ react: {} })).toBe(true);
        expect(isUnique({})).toBe(false);
    });

    it('names magic items by their affixes, and rares by the name they rolled', () => {
        const affixed = make('gloves', {
            affixes: [
                { id: 'sharp', value: 3 },
                { id: 'ofFury', value: 20 },
            ],
        });
        expect(getItemName(content, affixed)).toEqual({ name: 'Sharp hands of Fury' });
        expect(getItemName(content, make('gloves', { name: 'Brine Grasp' }))).toEqual({
            name: 'Brine Grasp',
            kind: 'hands',
        });
        expect(getItemName(content, make('ring', { name: 'Brine Grasp' }))).toEqual({
            name: 'ring',
        });
    });
});

describe('stats', () => {
    it('add up what affixes always add, with the items', () => {
        const hero = wearing({
            hands: make('gloves', {
                affixes: [
                    { id: 'sharp', value: 3 },
                    { id: 'tough', value: 5 },
                ],
            }),
            feet: make('boots', { affixes: [{ id: 'tough', value: 4 }] }),
        });
        const stats = getStats(content, hero);
        expect(stats.attackDamage).toBe(3);
        expect(stats.armor).toBe(9);
        expect(getStats(content, hero)).toBe(stats);
    });

    it('follow a condition as it flips, and back, without anything building up', () => {
        const hero = wearing({
            hands: make('gloves', { affixes: [{ id: 'ofNerve', value: 20 }] }),
        });
        const whole = getStats(content, hero);
        expect(whole.might).toBe(0);
        for (let flip = 0; flip < 50; flip++) {
            hero.health = 40;
            expect(getStats(content, hero).might).toBe(20);
            hero.health = 100;
            expect(getStats(content, hero)).toEqual(whole);
        }
        expect(getStats(content, hero)).toBe(whole);
    });

    it('go by the facts of how the wearer moves, which the simulation keeps', async () => {
        const world = createWorld();
        const simulation = createSimulation(content, world, strictHost);
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        hero.inventory = {
            bag: [],
            worn: { hands: make('gloves', { affixes: [{ id: 'ofStanding', value: 8 }] }) },
        };
        const step = (move: { x: number; y: number }, skill?: 'dodge') =>
            simulation.step(
                new Map([[hero.id, { move, aim: { x: 5, y: 0 }, ...(skill && { skill }) }]]),
            );
        for (let tick = 0; tick < 30; tick++) await step({ x: 1, y: 0 });
        expect(hero.pace).toMatchObject({ still: 0, moved: 30 });
        expect(getStats(content, hero).armor).toBe(0);
        // It stops at once, and remembers how long it moved before.
        for (let tick = 0; tick < 59; tick++) await step({ x: 0, y: 0 });
        expect(hero.pace).toMatchObject({ still: 59, moved: 30 });
        expect(getStats(content, hero).armor).toBe(0);
        await step({ x: 0, y: 0 });
        expect(getStats(content, hero).armor).toBe(8);
        await step({ x: 1, y: 0 });
        expect(getStats(content, hero).armor).toBe(0);

        expect(hero.sinceDodge).toBeUndefined();
        await step({ x: 0, y: 0 }, 'dodge');
        expect(hero.sinceDodge).toBe(1);
        await step({ x: 0, y: 0 });
        expect(hero.sinceDodge).toBe(2);
    });

    it('multiply what deals more, after increases', () => {
        const fury = { affixes: [{ id: 'ofFury', value: 20 }] };
        const hero = wearing({ hands: make('gloves', fury), feet: make('boots', fury) });
        const stats = getStats(content, hero);
        expect(stats.moreDamage).toBeCloseTo(0.44, 10);
        expect(
            getIncrease(content, hero, { ...stats, might: 50 as unknown as Points }, {}),
        ).toBeCloseTo(1.5 * 1.44, 10);
    });
});

describe('rolling', () => {
    const rollMany = (kind: string, rarity: 'magic' | 'rare' | 'legendary', level = 1) =>
        Array.from({ length: 300 }, (_, seed) =>
            rollItem(content, kind, level, rarity, createRng(seed)),
        );

    it('gives one of each family at most, and no more of each kind than the rarity allows', () => {
        for (const rarity of ['magic', 'rare', 'legendary'] as const) {
            for (const rolled of rollMany('gloves', rarity)) {
                const defs = (rolled.affixes ?? []).map(({ id }) => getAffixDef(content, id));
                const families = defs.map(({ family }) => family);
                expect(new Set(families).size).toBe(families.length);
                const most = { magic: 1, rare: 2, legendary: 3 }[rarity];
                expect(defs.filter(({ kind }) => kind === 'prefix').length).toBeLessThanOrEqual(
                    most,
                );
                expect(defs.filter(({ kind }) => kind === 'suffix').length).toBeLessThanOrEqual(
                    most,
                );
            }
        }
        // Gloves have three suffixes and two prefix families at level 1, so a legendary has five.
        expect(rollMany('gloves', 'legendary').map(getRarity)).not.toContain('rare');
        expect(rollMany('gloves', 'rare').map(getRarity)).not.toContain('legendary');
        expect(new Set(rollMany('gloves', 'magic').map(getRarity))).toEqual(new Set(['magic']));
    });

    it('always gives feet a prefix of their guaranteed family first', () => {
        for (const rarity of ['magic', 'rare', 'legendary'] as const) {
            for (const rolled of rollMany('boots', rarity)) {
                const [first] = (rolled.affixes ?? [])
                    .map(({ id }) => getAffixDef(content, id))
                    .filter(({ kind }) => kind === 'prefix');
                expect(first?.family).toBe('run');
            }
        }
        // Both of its members come up.
        const firsts = rollMany('boots', 'magic').map(({ affixes = [] }) => affixes[0]?.id);
        expect(new Set(firsts)).toEqual(new Set(['swift', 'hasty']));
    });

    it('rolls values within the tiers that the item level has opened, and only affixes that level reaches', () => {
        const valuesOf = (level: number) =>
            rollMany('gloves', 'legendary', level).flatMap(({ affixes = [] }) =>
                affixes.filter(({ id }) => id === 'sharp').map(({ value }) => value),
            );
        expect(new Set(valuesOf(1))).toEqual(new Set([2, 3, 4]));
        expect(new Set(valuesOf(7))).toEqual(new Set([2, 3, 4, 10, 11, 12]));
        const ids = (level: number) =>
            rollMany('gloves', 'legendary', level).flatMap(({ affixes = [] }) =>
                affixes.map(({ id }) => id),
            );
        expect(ids(2)).not.toContain('deep');
        expect(ids(3)).toContain('deep');
    });

    it('rolls better what grows on items of higher levels, and nothing else', () => {
        const grown = {
            ...content,
            affixes: {
                thick: {
                    ...{ ...affix('prefix'), family: 'thick', grows: true },
                    tiers: [{ level: 1, min: 4, max: 8 }],
                },
                sly: { ...affix('suffix'), family: 'sly' },
            },
        };
        const valuesAt = (level: number, wanted: string) => {
            const values = Array.from({ length: 200 }, (_, seed) =>
                rollItem(grown, 'gloves', level, 'magic', createRng(seed), { affixCount: 2 }),
            ).flatMap(({ affixes = [] }) =>
                affixes.filter(({ id }) => id === wanted).map(({ value }) => value),
            );
            return [...new Set(values)].sort((a, b) => a - b);
        };
        expect(valuesAt(1, 'thick')).toEqual([4, 5, 6, 7, 8]);
        expect(valuesAt(10, 'thick')).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18]);
        expect(valuesAt(10, 'sly')).toEqual([8]);
    });

    it('rolls the same item from the same random numbers, and names rares', () => {
        const roll = (seed: number) => rollItem(content, 'gloves', 5, 'rare', createRng(seed));
        expect(roll(7)).toEqual(roll(7));
        expect(new Set([1, 2, 3, 4, 5, 6].map((seed) => JSON.stringify(roll(seed)))).size).toBe(6);
        expect(roll(7)).toMatchObject({ kind: 'gloves', level: 5, name: 'Brine Grasp' });
        expect(rollItem(content, 'gloves', 5, 'magic', createRng(7))).not.toHaveProperty('name');
        expect(rollItem(content, 'gloves', 5, 'common', createRng(7))).toEqual({
            kind: 'gloves',
            level: 5,
        });
    });
});

it('gives an item the affixes of its own, which roll on nothing else and need no tag', () => {
    const own = { ...affix('suffix'), family: 'own', rollsOn: {} };
    const crown = { ...item('head'), inherent: ['own'] };
    const affixes = { own };
    expect(listAffixesFor({ affixes }, crown).map(([id]) => id)).toEqual(['own']);
    expect(listAffixesFor({ affixes }, item('head'))).toEqual([]);
    const items = { crown, hat: item('head') };
    const roll = (kind: string) =>
        rollItem({ ...content, items, affixes }, kind, 1, 'magic', createRng(1)).affixes;
    expect(roll('crown')?.map(({ id }) => id)).toEqual(['own']);
    expect(roll('hat')).toBeUndefined();
});

describe('tiers', () => {
    const might = { tiers: [{ level: 1, min: 3, max: 5 }], grows: true };
    const read = (level: number) =>
        listTiers(might, level).map(({ min, max }) => (min === max ? `${min}` : `${min}–${max}`));

    it('get a better one at every level up to 5, and then at every other, which moves the others down', () => {
        expect(read(1)).toEqual(['5', '4', '3']);
        expect(read(2)).toEqual(['6', '5', '4', '3']);
        expect(read(5)).toEqual(['9', '8', '7', '6', '5']);
        expect(read(6)).toEqual(read(5));
        expect(read(7)).toEqual(['10', '9', '8', '7', '6']);
        expect(read(10)).toEqual(['11', '10', '9', '8', '7']);
    });

    it('keep the middle one close to the curve, once there are five', () => {
        const large = { tiers: [{ level: 1, min: 600, max: 1000 }], grows: true };
        for (let level = 5; level <= 50; level++) {
            const middle = listTiers(large, level)[2]?.max ?? 0;
            const share = middle / (1000 * getPowerFactor(level));
            expect(share, `level ${level}`).toBeGreaterThan(0.93);
            expect(share, `level ${level}`).toBeLessThan(1.01);
        }
    });

    it('never go below the fifth', () => {
        expect(read(15)).toEqual(['16–17', '14–15', '12–13', '11', '10']);
        expect(read(50)).toHaveLength(5);
        const written = Array.from({ length: 7 }, (_, index) => ({
            ...{ level: 1, min: index, max: index },
        }));
        expect(listTiers({ tiers: written }, 1).map(({ max }) => max)).toEqual([6, 5, 4, 3, 2]);
    });

    it('never overlap, so that a value says which one it is of', () => {
        for (const max of [1, 2, 3, 5, 10, 12, 40])
            for (const min of [1, Math.ceil(max * 0.6), max])
                for (const level of [1, 5, 10, 25, 50]) {
                    const def = { tiers: [{ level: 1, min, max }], grows: true };
                    const tiers = listTiers(def, level);
                    for (const [index, tier] of tiers.entries()) {
                        expect(tier.min).toBeLessThanOrEqual(tier.max);
                        expect(tier.min).toBeGreaterThan(tiers[index + 1]?.max ?? 0);
                        for (const value of [tier.min, tier.max])
                            expect(findTier(def, level, value)?.rank).toBe(index + 1);
                    }
                }
    });

    it('take what is above or below all of them for the nearest', () => {
        expect(findTier(might, 1, 99)?.rank).toBe(1);
        expect(findTier(might, 1, 0)?.rank).toBe(3);
        expect(findTier({ tiers: [{ level: 5, min: 1, max: 2 }] }, 1, 1)).toBeUndefined();
    });

    it('are rarer the better they are', () => {
        const rng = createRng(1);
        const counts = [0, 0, 0, 0, 0];
        for (let roll = 0; roll < 2500; roll++) {
            const { rank = 0 } = findTier(might, 10, rollValue(might, 10, rng)) ?? {};
            counts[rank - 1] = (counts[rank - 1] ?? 0) + 1;
        }
        for (const [index, expected] of [125, 250, 500, 750, 875].entries()) {
            expect(counts[index]).toBeGreaterThan(0.8 * expected);
            expect(counts[index]).toBeLessThan(1.2 * expected);
        }
    });

    it('have other odds for an item that is rolled with them, and cost no more random numbers', () => {
        const affixes = { mighty: { ...affix('prefix'), family: 'might', ...might } };
        const roll = (seed: number, tierOdds?: TierOdds) => {
            const rng = createRng(seed);
            const options = { affixCount: 1, ...(tierOdds && { tierOdds }) };
            const rolled = rollItem({ ...content, affixes }, 'gloves', 10, 'magic', rng, options);
            const [{ value = 0 } = {}] = rolled.affixes ?? [];
            return { rank: findTier(might, 10, value)?.rank, state: rng.state };
        };
        for (let seed = 0; seed < 50; seed++) {
            expect(roll(seed, [0, 0, 0, 0, 1]).rank).toBe(1);
            expect(roll(seed, [1, 0, 0, 0, 0]).rank).toBe(5);
            expect(roll(seed, TIER_ODDS)).toEqual(roll(seed));
            expect(roll(seed, [0, 0, 0, 0, 1]).state).toBe(roll(seed).state);
        }
    });
});

describe('what affixes remember', () => {
    async function fight(hits: number) {
        const world = createWorld();
        const simulation = createSimulation(content, world, strictHost);
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        spawnActor(world, content, 'dummy', { x: 1, y: 0 });
        const gloves = make('gloves', { affixes: [{ id: 'ofCounting', value: 2 }] });
        hero.inventory = { bag: [], worn: { hands: gloves } };
        const still = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } };
        for (let hit = 0; hit < hits; hit++) {
            await simulation.step(new Map([[hero.id, { ...still, skill: 0 }]]));
            for (let tick = 0; tick < 6; tick++) await simulation.step(new Map([[hero.id, still]]));
        }
        return { world, simulation, hero, gloves, still };
    }

    it('is written by its reactions, on the item, and the stats follow it', async () => {
        const { hero, gloves } = await fight(3);
        expect(gloves.state).toEqual({ version: 3, affixes: { ofCounting: { hits: 3 } } });
        // Still the same item, wherever it is.
        expect(hero.inventory?.worn.hands).toBe(gloves);
        expect(getStats(content, hero).armor).toBe(6);
    });

    it('is forgotten when it is only for while it is worn, and the item comes off', async () => {
        const { simulation, hero, gloves, still } = await fight(2);
        await simulation.step(
            new Map([[hero.id, { ...still, item: { type: 'unequip', slot: 'hands' } }]]),
        );
        expect(hero.inventory?.bag[0]?.item).toBe(gloves);
        expect(gloves.state).toEqual({ version: 3, affixes: {} });

        const again = await fight(2);
        forgetTransientStates(content, again.world);
        expect(again.gloves.state?.affixes).toEqual({});
    });
});

describe('an affix that content lacks', () => {
    it('is left out wherever affixes count, and warned about once, also in a saved world', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        spawnActor(world, content, 'dummy', { x: 1, y: 0 });
        // Renamed since the world was saved, and with something it remembered.
        const remembered = { version: 1, affixes: { ofTheRenamed: { kept: 1 } } };
        const gloves = make('gloves', {
            affixes: [
                { id: 'sharp', value: 3 },
                { id: 'ofTheRenamed', value: 5 },
            ],
            state: remembered,
        });
        hero.inventory = { bag: [], worn: { hands: gloves } };
        const saved = JSON.parse(JSON.stringify(world)) as World;
        forgetTransientStates(content, saved);
        const simulation = createSimulation(content, saved, strictHost);
        const [wearer] = saved.actors;
        if (!wearer) throw new Error('No wearer');
        const still = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } };
        await simulation.step(new Map([[wearer.id, { ...still, skill: 0 }]]));
        for (let tick = 0; tick < 6; tick++) await simulation.step(new Map([[wearer.id, still]]));
        const item = wearer.inventory?.worn.hands;
        if (!item) throw new Error('No gloves');
        expect(getStats(content, wearer).attackDamage).toBe(3);
        expect(getItemName(content, item)).toEqual({ name: 'Sharp hands' });
        expect(describeAffix(content, item, { id: 'ofTheRenamed', value: 5 })).toEqual([]);
        expect(isHolding(content, wearer, item, 'ofTheRenamed')).toBe(true);
        // What it remembered is kept, should it come back.
        expect(item.state).toEqual(remembered);
        const warnings = warn.mock.calls.filter(([text]) => String(text).includes('ofTheRenamed'));
        expect(warnings).toHaveLength(1);
        warn.mockRestore();
    });
});

describe('what an affix asks of an item', () => {
    const blade = {
        ...item('hand'),
        weapon: {
            ...{ kind: 'blade', fights: 'melee', power: 'attack' },
            damage: { min: 1, max: 1 },
        },
        tags: ['light'],
    } as const satisfies ItemDef;

    it('is one of its tags, whether a weapon has it for what it is or it was given', () => {
        for (const tag of ['blade', 'melee', 'attack', 'light']) {
            expect(canRollOn({ rollsOn: { hand: [tag] } }, blade)).toBe(true);
            expect(canRollOn({ rollsOn: { hand: ['heavy', tag] } }, blade)).toBe(true);
        }
        expect(canRollOn({ rollsOn: { hand: ['heavy', 'ranged'] } }, blade)).toBe(false);
        expect(canRollOn({ rollsOn: { feet: ['light'] } }, item('feet'))).toBe(false);
        const slippers = { ...item('feet'), tags: ['light'] };
        expect(canRollOn({ rollsOn: { feet: ['light'] } }, slippers)).toBe(true);
    });

    it('counts for its slot alone', () => {
        const rollsOn = { hand: ['heavy'], feet: 'any' } as const;
        expect(canRollOn({ rollsOn }, blade)).toBe(false);
        expect(canRollOn({ rollsOn }, item('feet'))).toBe(true);
        expect(canRollOn({ rollsOn }, item('head'))).toBe(false);
        // Worn on either, one of them is enough.
        expect(canRollOn({ rollsOn }, { ...blade, wornOn: ['hand', 'feet'] })).toBe(true);
    });

    it('takes a weapon for both ranges as either', () => {
        const cards = { ...blade, weapon: { ...blade.weapon, fights: 'mixed' } } as const;
        expect(getItemTags(cards)).toEqual([
            ...['blade', 'melee', 'ranged', 'attack', 'oneHanded', 'light'],
        ]);
    });

    it('reads as words', () => {
        const rollsOn = { hand: ['blade', 'light'], feet: 'any' } as const;
        expect(describeRollsOn(rollsOn)).toBe('hand (blade or light), feet');
    });
});

describe('single-wielding', () => {
    const enGarde = defineAffix({
        ...affix('prefix'),
        ...{ family: 'guard', rollsOn: { hand: 'any' } },
        when: {
            text: 'Alone',
            holds: ({ isSingleWielding }) => isSingleWielding,
            stats: (value) => ({ armor: value }),
        },
    });
    const weapon: WeaponDef = {
        ...{ kind: 'blade', fights: 'melee', power: 'attack' },
        damage: { min: 1, max: 1 },
    };
    const armed: Content = {
        ...content,
        actors: {
            ...content.actors,
            hero: {
                ...content.actors.hero!,
                body: {
                    slots: [slot('main', 'hand'), slot('off', 'hand'), slot('feet', 'feet')],
                    size: { width: 4, height: 4 },
                },
            },
        },
        items: {
            blade: { ...item('hand'), weapon },
            pike: { ...item('hand'), weapon, fills: 2 },
            shield: item('hand'),
            boots: item('feet'),
        },
        affixes: { enGarde },
    };
    const getArmor = (worn: Record<string, Item>) => {
        const hero = spawnActor(createWorld(), armed, 'hero', { x: 0, y: 0 });
        hero.inventory = { bag: [], worn };
        return getStats(armed, hero).armor;
    };
    const guarded = (kind: string) => make(kind, { affixes: [{ id: 'enGarde', value: 8 }] });

    it('is one weapon in either hand, and nothing in the other', () => {
        expect(getArmor({ main: guarded('blade') })).toBe(8);
        expect(getArmor({ off: guarded('blade') })).toBe(8);
        expect(getArmor({ main: guarded('blade'), feet: make('boots') })).toBe(8);
        expect(getArmor({ main: guarded('blade'), off: make('blade') })).toBe(0);
        expect(getArmor({ main: guarded('blade'), off: make('shield') })).toBe(0);
        const pike = guarded('pike');
        expect(getArmor({ main: pike, off: pike })).toBe(0);
    });
});
