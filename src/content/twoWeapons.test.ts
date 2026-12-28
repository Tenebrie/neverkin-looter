import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { DamageType, ItemDef } from '../sim/api.ts';
import type { EventOf, SimEvent } from '../sim/events.ts';
import { createSimulation } from '../sim/simulation.ts';
import { getSkillMix } from '../sim/stats.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { HEAVY } from './attacks/weaponAttacks.ts';
import type { AttackHit, WeaponSkillDef } from './defineWeaponSkill.ts';
import { defineWeaponSkill } from './defineWeaponSkill.ts';
import { content } from './gameContent.ts';
import type { WeaponKind } from './weaponKinds.ts';

let sparks: number[] = [];
let heard: Pick<AttackHit, 'targets' | 'isFirst' | 'isHeavy'>[] = [];
/** With numbers of its own, so that balance changes don't matter here. `spark` doesn't go by the weapon. */
const trial: WeaponSkillDef<{ damage: number; spark: number }> = {
    name: 'Trial',
    description: () => '',
    icon: 'M0 0 Z',
    theme: { hot: 0, main: 0, deep: 0 },
    category: 'basic',
    scales: { damage: 'weapon', spark: 'spell' },
    pace: { windup: 0.2, recovery: 0.2 },
    combo: { lights: 2, buff: 'drawing' },
    values: { damage: 1, spark: 1 },
    onHit({ values }, { targets, isFirst, isHeavy }) {
        heard.push({ targets, isFirst, isHeavy });
        sparks.push(values.spark);
    },
};

const make = (
    kind: WeaponKind,
    damage: number,
    { speed = 1, type = 'physical' }: { speed?: number; type?: DamageType } = {},
): ItemDef => {
    const found = Object.values<ItemDef>(content.items).find(({ weapon }) => weapon?.kind === kind);
    if (!found?.weapon) throw new Error(`No weapon is a ${kind}`);
    const weapon = { ...found.weapon, damage: { min: damage, max: damage }, speed };
    return { ...found, weapon, stats: {}, types: {}, weakType: type };
};
const items = {
    sword: make('sword', 10),
    hotSword: make('sword', 30, { type: 'fire', speed: 2 }),
    coldPistol: make('handgun', 20, { type: 'cold', speed: 0.5 }),
    spear: make('spear', 40),
    maul: make('maul', 10),
};
const { warden } = content.classes;
const fixed = {
    ...content,
    items: { ...content.items, ...items },
    skills: {
        ...content.skills,
        ...defineWeaponSkill('trial', 'sword', trial),
        ...defineWeaponSkill('joint', 'sword', { ...trial, twoWeapons: 'combined' }),
    },
    classes: {
        ...content.classes,
        warden: { ...warden, stats: { spellPower: 7 }, skills: ['trial', 'joint'] },
    },
};
const [DOUBLE, COMBINED] = [0, 1];

type Kind = keyof typeof items | undefined;
const hold = (main: Kind, off?: Kind) => ({
    bag: [],
    worn: {
        ...(main && { mainHand: { id: 900, kind: main } }),
        ...(off && { offHand: { id: 901, kind: off } }),
    },
});

function setup(main: Kind, off?: Kind) {
    heard = [];
    sparks = [];
    const world = createWorld(1);
    const simulation = createSimulation(fixed, world, strictHost);
    const player = spawnActor(world, fixed, 'warden', { x: 0, y: 0 }, { body: 'human' });
    player.inventory = hold(main, off);
    const step = (skill?: number) => {
        const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };
        const asked = skill === undefined ? input : { ...input, skill };
        return simulation.step(new Map([[player.id, asked]]));
    };
    /** Attacks once, and returns what came of it and how many ticks it took. */
    const attack = async (slot = DOUBLE) => {
        const events: SimEvent[] = await step(slot);
        let ticks = 1;
        for (; player.action; ticks++) events.push(...(await step()));
        // What it fired may still be on its way.
        for (let left = 25; left > 0; left--) events.push(...(await step()));
        const of = <Type extends SimEvent['type']>(type: Type) =>
            events.filter((event): event is EventOf<Type> => event.type === type);
        return {
            ticks,
            skills: of('skill').map(({ skill, hand }) => [skill, hand]),
            hits: of('hit').map(({ amount, damageType }) => [Math.round(amount), damageType]),
            explosions: of('explosion'),
        };
    };
    const attackOften = async (times: number, slot = DOUBLE) => {
        const all = [];
        for (let time = 0; time < times; time++) all.push(await attack(slot));
        return all;
    };
    const addDummy = (x: number, y = 0) => spawnActor(world, fixed, 'targetDummy', { x, y });
    return { player, step, attack, attackOften, addDummy };
}
const heavy = (damage: number) => Math.round(damage * HEAVY.damage);

describe('a heavy attack with two weapons', () => {
    it('is one of each at once, in full, and only one for the skill', async () => {
        const { attackOften, attack, addDummy } = setup('sword', 'hotSword');
        addDummy(2);
        expect((await attackOften(2)).map(({ skills }) => skills)).toEqual([
            [['trial', 0]],
            [['trial', 1]],
        ]);
        heard = [];
        const { skills, hits } = await attack();
        expect(skills).toEqual([
            ['trialHeavy', 0],
            ['trialHeavy', 1],
        ]);
        expect(hits).toEqual([
            [heavy(10), 'physical'],
            [heavy(30), 'fire'],
        ]);
        expect(heard).toHaveLength(1);
        expect(heard[0]).toMatchObject({ isFirst: true, isHeavy: true });
    });

    it('is what each weapon does by itself, if they are of different kinds', async () => {
        for (const [main, off, expected] of [
            ['sword', 'coldPistol', ['trialHeavy', 'trialHandgunHeavy']],
            ['coldPistol', 'sword', ['trialHandgunHeavy', 'trialHeavy']],
        ] as const) {
            const { attackOften, addDummy } = setup(main, off);
            addDummy(2);
            const [first, second, third] = await attackOften(3);
            const light = expected.map((name) => name.replace('Heavy', ''));
            expect([first?.skills[0]?.[0], second?.skills[0]?.[0]]).toEqual(light);
            expect(third?.skills).toEqual(expected.map((name, hand) => [name, hand]));
            expect(third?.hits.toSorted()).toEqual([
                [heavy(10), 'physical'],
                [heavy(20), 'cold'],
            ]);
            expect(heard.filter(({ isHeavy }) => isHeavy)).toHaveLength(1);
        }
    });

    it('tells of each enemy once, whichever of the two reaches them', async () => {
        const { attackOften, attack, addDummy } = setup('maul', 'maul');
        // One in the middle, and one that only the weapon on its side gets to.
        const dummies = [addDummy(2), addDummy(2, 3.7), addDummy(2, -3.7)];
        await attackOften(2);
        heard = [];
        const { hits, explosions } = await attack();
        expect(explosions.map(({ position }) => Math.sign(position.y))).toEqual([1, -1]);
        expect(hits).toHaveLength(4);
        const met = heard.flatMap(({ targets }) => targets.map(({ id }) => id));
        expect(met.toSorted()).toEqual(dummies.map(({ id }) => id).toSorted());
        expect(heard.map(({ isFirst }) => isFirst)).toEqual([true, false]);
    });

    it('takes no turn, so both get as many light ones', async () => {
        const { attackOften } = setup('sword', 'hotSword');
        const hands = (await attackOften(9)).map(({ skills }) => skills.map(([, hand]) => hand));
        const combo = [[0], [1], [0, 1]];
        expect(hands).toEqual([...combo, ...combo, ...combo]);
    });
});

describe('a skill that combines both weapons', () => {
    it.each([
        ['sword', 'hotSword', 'jointHeavy'],
        ['sword', 'coldPistol', 'jointHeavy'],
        ['coldPistol', 'sword', 'jointHandgunHeavy'],
    ] as const)('with %s and %s makes one attack of the main hand', async (main, off, name) => {
        const { player, attackOften, addDummy } = setup(main, off);
        addDummy(2);
        const all = await attackOften(6, COMBINED);
        // Both light ones are as without it.
        expect(all[0]?.skills[0]?.[1]).toBe(0);
        expect(all[1]?.skills[0]?.[1]).toBe(1);
        const [mainDamage, offDamage] = [main, off].map((kind) => items[kind].weapon!.damage.min);
        const sum = mainDamage! + offDamage!;
        for (const { skills, hits } of [all[2], all[5]].flatMap((one) => one ?? [])) {
            expect(skills).toEqual([[name, 'both']]);
            expect(hits.map(([amount]) => amount)).toEqual([heavy(sum)]);
        }
        expect(heard.filter(({ isHeavy }) => isHeavy)).toHaveLength(2);
        // What doesn't go by a weapon is there once, however many there are.
        expect(new Set(sparks)).toEqual(new Set([7]));
        const mix = getSkillMix(fixed, player, name, 'both');
        for (const [kind, damage] of [
            [main, mainDamage!],
            [off, offDamage!],
        ] as const)
            expect(mix[items[kind].weakType!]).toBeCloseTo(damage / sum);
    });
});

describe.each([
    ['one weapon', 'sword', undefined, 10],
    ['one in the off-hand', undefined, 'sword', 10],
    ['a two-handed weapon', 'spear', undefined, 40],
    ['bare hands', undefined, undefined, 0],
] as const)('with %s', (_, main, off, damage) => {
    it.each([DOUBLE, COMBINED])('a heavy attack is a single one (%i)', async (slot) => {
        const { attackOften, addDummy } = setup(main, off);
        addDummy(1.8);
        const [, , third] = await attackOften(3, slot);
        expect(third?.skills).toHaveLength(1);
        expect(third?.skills[0]?.[0]).toMatch(/Heavy$/);
        expect(third?.skills[0]?.[1]).toBeUndefined();
        expect(third?.hits.map(([amount]) => amount)).toEqual([heavy(damage)]);
        expect(heard).toHaveLength(3);
    });
});

it('takes as long for a light attack as its weapon does, and the average for a heavy one', async () => {
    const ticksOf = async (main: Kind, off?: Kind) =>
        (await setup(main, off).attackOften(6)).map(({ ticks }) => ticks);
    const expectClose = (found: readonly number[], expected: readonly number[]) =>
        found.forEach((ticks, index) =>
            expect(Math.abs(ticks - (expected[index] ?? 0)), `${index}`).toBeLessThanOrEqual(1),
        );
    /** 0.4 seconds at speed 1. */
    const at = (speed: number, times = 1) => (24 * times) / speed;
    const heavyTimes = (HEAVY.windup + HEAVY.recovery) / 2;
    const combo = [at(2), at(0.5), at((2 + 0.5) / 2, heavyTimes)];
    expectClose(await ticksOf('hotSword', 'coldPistol'), [...combo, ...combo]);
    expectClose(await ticksOf('sword', 'sword'), await ticksOf('sword'));
});

describe('changing weapons in the middle of a combo', () => {
    it.each([DOUBLE, COMBINED])('attacks with what is there by then (%i)', async (slot) => {
        const { player, attackOften, attack } = setup('sword', 'hotSword');
        await attackOften(2, slot);
        player.inventory = hold('sword');
        expect((await attack(slot)).skills).toHaveLength(1);
        await attackOften(2, slot);
        player.inventory = hold('coldPistol', 'sword');
        const { skills } = await attack(slot);
        expect(skills).toHaveLength(slot === DOUBLE ? 2 : 1);
        expect(skills[0]?.[0]).toMatch(/HandgunHeavy$/);
    });

    it('goes on with the other one if one is taken off while it winds up', async () => {
        const { player, step, attackOften, addDummy } = setup('sword', 'hotSword');
        addDummy(2);
        await attackOften(2);
        await step(DOUBLE);
        player.inventory = hold(undefined, 'hotSword');
        const events = [];
        while (player.action) events.push(...(await step()));
        expect(events.flatMap((one) => (one.type === 'hit' ? [one.damageType] : []))).toEqual([
            'fire',
        ]);
        expect(player.swings).toBe(3);
    });

    it('stops if what leads is gone, and is due again', async () => {
        const { player, step, attackOften, attack } = setup('sword', 'coldPistol');
        await attackOften(2);
        await step(DOUBLE);
        player.inventory = hold(undefined, 'coldPistol');
        await step();
        expect(player.action).toBeNull();
        expect((await attack()).skills).toEqual([['trialHandgunHeavy', undefined]]);
    });
});
