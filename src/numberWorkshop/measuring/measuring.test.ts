import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { content as gameContent } from '../../content/gameContent.ts';
import { defineAffix } from '../../sim/affixes.ts';
import type { Content } from '../../sim/content.ts';
import { definePlayerSkill } from '../../content/defineSkill.ts';
import type { Item, ItemDef } from '../../sim/items.ts';
import { getStats } from '../../sim/stats.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { runBasicFight } from './basicFight.ts';
import { addAffix, removeAffix, summariseAffixes } from './measureAffixes.ts';
import { getArms, listArms, summariseArms, takeArms } from './measureArms.ts';
import type { Build } from '../expectedCurve.ts';
import type { GearedLife } from './gearedLife.ts';
import { chooseBuilds } from './chooseBuilds.ts';
import { getItemPlace, wearBase } from './measureItems.ts';
import { takeNewBases, wearBest } from './gearedPlayer.ts';
import { createPlainContent, flattenAffix } from './plainContent.ts';
import { rollHaul, surveyRift } from './riftHaul.ts';
import { createRng } from '../../sim/rng.ts';
import { sumSources } from '../damageSources.ts';
import { spreadOut, summariseLives } from './summary.ts';
import { HIGHER_LEVELS } from '../../content/defineHigherBase.ts';

const content = createPlainContent(gameContent, 20);

it('counts what only holds sometimes for half, on top of what always holds', () => {
    const affix = defineAffix({
        ...{ name: 'Moody', kind: 'suffix', family: 'mood', rollsOn: { head: 'any' } },
        tiers: [{ level: 1, min: 10, max: 10 }],
        stats: (value) => ({ armor: value }),
        when: { text: '', holds: () => false, stats: (value) => ({ armor: value, haste: value }) },
        against: { text: '', holds: () => false, stats: (value) => ({ might: value }) },
    });
    const flat = flattenAffix(affix);
    expect(flat.stats?.(10, {}, 0)).toEqual({ armor: 15, haste: 5, might: 5 });
    expect(flat.when).toBeUndefined();
    expect(flat.against).toBeUndefined();
});

/** A class whose builder deals 10 and fills 2 of 10, and whose spender deals 20 and costs 2, a second each. */
function createSimpleFight(): Content {
    const createSkill = (name: string, damage: number) =>
        definePlayerSkill({
            ...{ name, description: () => '', icon: '', values: {} },
            ...{ theme: { hot: 0, main: 0, deep: 0 }, vfx: {} },
            ...{ windup: 0.5, recovery: 0.5, moveFactor: 1, area: { range: 9, arc: 1 } },
            changeSelf: (self) => (damage > 10 ? self.take('charge', 2) : self.give('charge', 2)),
            canUse: (self) => damage === 10 || self.stacksOf('charge') >= 2,
            execute(ctx) {
                for (const target of ctx.targets()) void ctx.damage(target, damage);
            },
        });
    const { hexdealer } = content.classes ?? {};
    if (!hexdealer) throw new Error('No class to start from');
    return {
        ...content,
        skills: {
            ...content.skills,
            strike: createSkill('Strike', 10),
            spend: createSkill('Spend', 20),
        },
        buffs: { ...content.buffs, charge: { maxStacks: 10 } },
        classes: {
            tester: {
                ...hexdealer,
                opensAt: {},
                vessel: { style: 'sap', buffs: ['charge'], full: 10 },
                ...{ wears: [], skills: ['strike'], secondary: 'spend' },
            },
        },
    };
}

it('fills and spends in turns, and averages over whole rounds', async () => {
    const simple = createSimpleFight();
    const fight = (routine: 'builder' | 'spender' | 'both') => {
        const setup = { kind: 'tester', level: 1, enemies: 1, seconds: 60, seed: 1 } as const;
        return runBasicFight(simple, { ...setup, routine }, strictHost);
    };
    const [builder, spender, both] = [
        await fight('builder'),
        await fight('spender'),
        await fight('both'),
    ];
    // Bleeding comes on top of what the skills say.
    expect(spender.average / builder.average).toBeGreaterThan(1.8);
    expect(spender.average / builder.average).toBeLessThan(2.4);
    // Five of each make a round.
    expect(both.building).toBeCloseTo(0.5, 1);
    expect(both.average).toBeGreaterThan(builder.average * 1.3);
    expect(both.average).toBeLessThan(spender.average * 0.9);
    expect(both.bestSecond).toBeGreaterThanOrEqual(both.bestFive);
});

it('wears what is better for what someone wants, and leaves the rest', () => {
    const gloves = (stats: ItemDef['stats']): ItemDef => ({
        ...{ name: '', wornOn: 'hands', shape: ['#'], icon: '' },
        ...(stats && { stats }),
    });
    const own = {
        ...content,
        items: {
            ...content.items,
            heavy: gloves({ attackDamage: 3 }),
            bright: gloves({ spellPower: 6 }),
        },
    };
    const dress = (build: 'attack' | 'spell') => {
        const actor = spawnActor(createWorld(1), own, 'hexdealer', { x: 0, y: 0 });
        const found: Item[] = [
            { id: 900, kind: 'heavy', level: 1 },
            { id: 901, kind: 'bright', level: 1 },
        ];
        const count = wearBest(own, actor, found, 1, build);
        return { count, stats: getStats(own, actor), worn: actor.inventory?.worn.hands?.kind };
    };
    expect(dress('attack')).toMatchObject({ count: 1, worn: 'heavy' });
    expect(dress('spell')).toMatchObject({ count: 1, worn: 'bright' });
    expect(dress('attack').stats.attackDamage).toBeGreaterThan(2);
});

it('takes the new base of a weapon with the affixes of the old one, as soon as there is one', () => {
    const actor = spawnActor(createWorld(1), content, 'warden', { x: 0, y: 0 });
    const spear = {
        ...{ id: 900, kind: 'ashSpear', level: 1 },
        affixes: [{ id: 'mighty', value: 5 }],
    };
    actor.inventory!.worn = { mainHand: spear, offHand: spear };
    const items = Object.entries(content.items ?? {}).filter(
        ([, { weapon }]) => !weapon || weapon.kind === 'spear',
    );
    const spears = { ...content, items: Object.fromEntries(items) };
    let id = 1000;
    const goUp = (level: number) => {
        takeNewBases(spears, actor, level, 'hybrid', () => id++);
        return actor.inventory!.worn.mainHand;
    };
    const { from } = HIGHER_LEVELS;
    expect(goUp(from - 1)).toEqual(spear);
    expect(goUp(from)).toEqual({ ...spear, kind: 'boathookPike', level: from });
    const { spellPower } = getStats(content, actor);
    const later = goUp(12);
    expect(later?.affixes).toEqual(spear.affixes);
    expect(later?.level).toBe(12);
    expect(getStats(content, actor).spellPower).toBeGreaterThan(spellPower);
});

it('goes on with bases where they are planned, each up to the next one', () => {
    const { items = {} } = createPlainContent(gameContent, 32);
    const pikes = Object.entries(items).filter(([kind]) => kind.startsWith('boathookPike'));
    expect(pikes.map(([, { dropLevels }]) => dropLevels)).toEqual([
        { from: HIGHER_LEVELS.from, to: 11 },
        { from: 12, to: 15 },
        { from: 16, to: 20 },
        { from: 21, to: 25 },
        { from: 26, to: 30 },
        { from: 31 },
    ]);
});

it('leaves out later bases of what doesn’t drop yet', () => {
    const { items = {} } = createPlainContent(gameContent, 32);
    const all = Object.entries(gameContent.items as Record<string, ItemDef>);
    for (const [kind] of all.filter(([, { drop }]) => drop === undefined))
        expect(Object.keys(items).filter((one) => one.startsWith(kind))).toEqual([kind]);
});

it('says how many items are worn from a rift only where one is cleared at that level', () => {
    const at = (level: number, worn?: number) => ({
        ...{ level, stats: {}, perRift: {}, secondsToDie: 10 },
        ...(worn !== undefined && { worn }),
    });
    const lives = [
        [at(1, 4), at(2)],
        [at(1, 6), at(2)],
    ];
    const { gear } = summariseLives({ kind: 'warden', build: 'spell' }, lives);
    expect(gear.map(({ worn }) => worn)).toEqual([5, undefined]);
});

it('finds everything in a rift that drops something', async () => {
    const survey = await surveyRift(content, 3, 1, strictHost);
    expect(survey.monsters).toBeGreaterThan(20);
    expect(survey.experience).toBeGreaterThan(300);
    // The boss, and the chests of the side rooms.
    expect(survey.drops.filter(({ rank }) => rank.each).length).toBeGreaterThan(1);
    const who = spawnActor(createWorld(1), content, 'dancer', { x: 0, y: 0 });
    const roll = () => rollHaul(content, survey, 3, who, createRng(5));
    expect(roll().length).toBeGreaterThan(5);
    expect(roll()).toEqual(roll());
});

it('tells the typical one from the lucky ones', () => {
    expect(spreadOut([5, 1, 2, 3, 4, 6, 7, 8, 9, 10, 100])).toEqual({
        ...{ low: 2, typical: 6, high: 10, most: 100 },
    });
});

it('puts an affix on one thing that can have it, and takes it off all of them', () => {
    const worn = {
        left: { id: 1, kind: 'silverNeedle', level: 10 },
        torso: { id: 2, kind: 'quiltedVest', level: 10 },
    };
    const having = addAffix(content, worn, 'sturdy', 10);
    expect(having?.left).toEqual(worn.left);
    expect(having?.torso?.affixes?.map(({ id }) => id)).toEqual(['sturdy']);
    expect(removeAffix(having ?? {}, 'sturdy')).toEqual(worn);
    expect(addAffix(content, { left: worn.left }, 'sturdy', 10)).toBeUndefined();
});

/** Someone who wears nothing, and deals this much to one enemy and to five. */
const createLife = (kind: string, build: Build, damage: number): GearedLife => ({
    ...{ kind, build, damage: { 1: damage, 5: damage }, secondsToDie: 10 },
    ...{ skills: [], worn: {}, arms: [], wears: { affixes: [], items: [] } },
    ...{ sources: { 1: {}, 5: {} }, gains: { affixes: {}, items: {}, places: {}, arms: {} } },
});

it('compares those who wear an affix only with players who are like them', () => {
    const live = (kind: string, damage: number, wears: string[]) => ({
        ...createLife(kind, 'hybrid', damage),
        wears: { affixes: wears, items: [] },
        gains: {
            ...{ items: {}, places: {}, arms: {} },
            affixes: { sturdy: { 1: 0.1, 5: 0.2, survival: 0 } },
        },
    });
    const lives = [
        ...[live('dancer', 300, ['sturdy']), live('dancer', 100, [])],
        ...[live('warden', 30, ['sturdy']), live('warden', 10, [])],
    ];
    const [sturdy] = summariseAffixes(content, lives);
    expect(sturdy).toMatchObject({ id: 'sturdy', wornBy: 0.5 });
    expect(sturdy?.havingIt?.[1]).toBeCloseTo(2);
    expect(sturdy?.gains.hybrid?.[5]).toBeCloseTo(0.2);
});

it('tells where every bit of damage came from', async () => {
    const fight = (kind: string, enemies: 1 | 5) =>
        runBasicFight(
            content,
            { kind, level: 5, enemies, routine: 'both', seconds: 25, seed: 1 },
            strictHost,
        );
    for (const kind of ['hexdealer', 'warden', 'dancer'])
        for (const enemies of [1, 5] as const) {
            const { average, sources } = await fight(kind, enemies);
            expect(sumSources(sources)).toBeCloseTo(average, 3);
        }
    const { sources } = await fight('warden', 1);
    expect(sources.nature).toBeGreaterThan(0);
    expect(sources.poisoned).toBeGreaterThan(0);
    // Only what stitches share has no type of its own.
    expect(sources.other ?? 0).toBeCloseTo(0);
});

it('wears a base in every slot of its place, and nothing else there', () => {
    const actor = spawnActor(createWorld(1), content, 'hexdealer', { x: 0, y: 0 });
    const { worn } = actor.inventory!;
    const count = (kind: string) =>
        Object.values(wearBase(content, actor, worn, kind) ?? {}).filter(
            (item) => getItemPlace(content.items![item.kind]!) === 'weapon',
        );
    expect(count('harbourCutlass').map(({ kind }) => kind)).toEqual([
        ...['harbourCutlass', 'harbourCutlass'],
    ]);
    // It only does something alone.
    expect(count('overlock').map(({ kind }) => kind)).toEqual(['overlock']);
    expect(new Set(count('lightningStaff').map(({ id }) => id)).size).toBe(1);
    expect(actor.inventory?.worn).toBe(worn);
});

it('tries every weapon alone, and every two that take one hand each', () => {
    const all = listArms(content, 10);
    expect(all).toContainEqual(['pylonStaff']);
    expect(all.filter((arms) => arms.includes('pylonStaff'))).toHaveLength(1);
    expect(all).toContainEqual(['swordcane']);
    expect(all).toContainEqual(['swordcane', 'swordcane']);
    expect(all).toContainEqual(['boltThrower', 'swordcane']);
    expect(new Set(all.map((arms) => arms.toSorted().join())).size).toBe(all.length);

    const actor = spawnActor(createWorld(1), content, 'warden', { x: 0, y: 0 });
    const { worn } = actor.inventory!;
    for (const arms of [['pylonStaff'], ['swordcane'], ['swordcane', 'swordcane']])
        expect(getArms(content, takeArms(content, actor, worn, arms) ?? {})).toEqual(arms);
    expect(takeArms(content, actor, worn, ['pylonStaff', 'swordcane'])).toBeUndefined();
});

it('keeps the best, the middle and the worst of those who are alike', () => {
    const lives = Array.from({ length: 30 }, (_, index) => ({
        ...createLife('warden', 'attack', index),
        arms: ['sword'],
    }));
    const builds = chooseBuilds([...lives, { ...lives[0]!, build: 'spell' }]);
    const ranks = builds.filter(({ build }) => build === 'attack').map((one) => one.ranks[1]);
    expect(ranks).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 30]);
    expect(builds[0]?.damage[1]).toBe(29);
    expect(builds.filter(({ build }) => build === 'spell')).toHaveLength(1);
    expect(summariseArms(lives)).toMatchObject([{ weapons: ['sword'], heldBy: 1 }]);
});
