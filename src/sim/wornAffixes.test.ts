import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { AffixDef } from './affixes.ts';
import { defineAffix, raiseValue } from './affixes.ts';
import type { Content } from './content.ts';
import type { Item, SlotDef } from './items.ts';
import { createSimulation } from './simulation.ts';
import type { Points } from './statPoints.ts';
import { countPoints } from './statPoints.ts';
import {
    getAfterDodgeStats,
    getAgainstStats,
    getStats,
    isHolding,
    listAlignments,
    listSources,
} from './stats.ts';
import { createWorld, spawnActor } from './world.ts';
import { getAffixValue, listWornAffixes } from './wornAffixes.ts';

const slot = (name: string, takes: string): SlotDef => ({
    ...{ name, label: name, takes, at: { x: 0, y: 0 }, size: { width: 2, height: 2 } },
});
const look = { icon: '', shape: ['#'] };
const about = (family: string) => ({
    ...({ name: family, kind: 'prefix', family, rollsOn: {} } as const),
    tiers: [{ level: 1, min: 10, max: 10 }],
});

/** The values that a reaction saw. */
let heard: number[] = [];

const affixes: Record<string, AffixDef> = {
    // 100% for its own item, 50% for the chest, with the other hand empty.
    bold: defineAffix({
        ...about('bold'),
        needs: ({ isSingleWielding }) => isSingleWielding,
        stats: (value) => ({ health: value }),
        power: [
            { text: '{power} here', to: 'thisItem', share: (value) => value / 100 },
            { text: '{power} there', to: ['chest'], share: (value) => value / 200 },
        ],
    }),
    steady: defineAffix({ ...about('steady'), stats: (value) => ({ armor: value }) }),
    // The same whatever it rolled.
    fixed: defineAffix({
        ...about('fixed'),
        stats: (_value, _state, power) => ({ movementSpeed: raiseValue(5, power) / 100 }),
    }),
    whole: defineAffix({ ...about('whole'), grows: true, stats: (value) => ({ health: value }) }),
    conditional: defineAffix({
        ...about('conditional'),
        when: { text: '', holds: () => true, stats: (value) => ({ spellPower: value }) },
    }),
    remembering: defineAffix<{ count: number }>({
        ...about('remembering'),
        state: { count: 2 },
        stats: (value, { count }) => ({ barrier: value * count }),
    }),
    dodging: defineAffix({
        ...about('dodging'),
        afterDodge: { text: '', seconds: 1, stats: (value) => ({ might: value }) },
    }),
    picky: defineAffix({
        ...about('picky'),
        against: { text: '', holds: () => true, stats: (value) => ({ might: value }) },
    }),
    aligned: defineAffix({ ...about('aligned'), types: (value) => ({ fire: value / 100 }) }),
    furious: defineAffix({ ...about('furious'), stats: (value) => ({ moreDamage: value / 100 }) }),
    hearing: defineAffix({
        ...about('hearing'),
        react: { update: ({ value }) => void heard.push(value) },
    }),
};

const content: Content = {
    room: { width: 20, height: 20 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
            skills: [],
            body: {
                slots: [
                    slot('main', 'hand'),
                    slot('off', 'hand'),
                    slot('body', 'chest'),
                    slot('top', 'head'),
                ],
                size: { width: 4, height: 4 },
            },
        },
    },
    skills: {},
    items: {
        foil: {
            ...{ ...look, name: 'Foil', wornOn: 'hand' },
            weapon: {
                ...{ kind: 'blade', fights: 'melee', power: 'attack' },
                damage: { min: 1, max: 1 },
            },
        },
        shield: { ...look, name: 'Shield', wornOn: 'hand' },
        coat: { ...look, name: 'Coat', wornOn: 'chest' },
        hat: { ...look, name: 'Hat', wornOn: 'head' },
    },
    affixes,
};

const shield: Item = { id: 9, kind: 'shield' };
const make = (id: number, kind: string, rolled: Record<string, number>): Item => ({
    ...{ id, kind },
    affixes: Object.entries(rolled).map(([affix, value]) => ({ id: affix, value })),
});
const wearing = (worn: Record<string, Item>) => {
    const world = createWorld();
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.inventory = { bag: [], worn };
    return { world, hero };
};

const toNumber = (points?: Points) => (points ? countPoints(points) : undefined);

describe('Affix Power', () => {
    it('raises everything that an affix does, and nothing without it', async () => {
        const rolled = {
            ...{ steady: 10, conditional: 10, remembering: 10, dodging: 10 },
            ...{ picky: 10, aligned: 10, furious: 10, hearing: 10 },
        };
        const main = make(1, 'foil', { ...rolled, bold: 100 });
        const readAll = async (worn: Record<string, Item>) => {
            heard = [];
            const { world, hero } = wearing(worn);
            const stats = getStats(content, hero);
            const { armor, spellPower, barrier, moreDamage } = stats;
            await createSimulation(content, world, strictHost).step(new Map());
            return [
                ...[armor, spellPower, barrier, moreDamage * 100],
                toNumber(getAfterDodgeStats(content, hero, stats, 0)?.might),
                toNumber(
                    getAgainstStats(content, hero, stats, () => ({ statuses: 0, has: () => false }))
                        ?.might,
                ),
                (listAlignments(content, hero)[0]?.own.fire ?? 0) * 100,
                (listSources(content, hero, 'moreDamage')[0]?.value ?? 0) * 100,
                ...heard,
            ].map((value) => Math.round((value ?? 0) * 1000) / 1000);
        };
        expect(await readAll({ main })).toEqual([20, 20, 40, 20, 20, 20, 20, 20, 20]);
        // The same item, once something is in the other hand.
        expect(await readAll({ main, off: shield })).toEqual([10, 10, 20, 10, 10, 10, 10, 10, 10]);
    });

    it('reaches its item and the slots it names, and no others', () => {
        const { hero } = wearing({
            main: make(1, 'foil', { bold: 60 }),
            body: make(2, 'coat', { steady: 10 }),
            top: make(3, 'hat', { steady: 10 }),
        });
        const values = listWornAffixes(content, hero).map(({ item, id, value }) => [
            ...[item.kind, id, value],
        ]);
        expect(values).toEqual([
            ['foil', 'bold', 60],
            ['coat', 'steady', 13],
            ['hat', 'steady', 10],
        ]);
        expect(getStats(content, hero).armor).toBe(23);
    });

    it('keeps everything whole', () => {
        const { hero } = wearing({
            main: make(1, 'foil', { bold: 55, whole: 5, steady: 3 }),
        });
        const of = (id: string) => listWornAffixes(content, hero).find((one) => one.id === id);
        expect(of('whole')).toMatchObject({ value: 8, power: 0.55 });
        expect(of('steady')).toMatchObject({ value: 5, power: 0.55 });
    });

    it('reaches amounts that don’t go by what was rolled', () => {
        const { hero } = wearing({
            main: make(1, 'foil', { bold: 100 }),
            body: make(2, 'coat', { fixed: 3 }),
            top: make(3, 'hat', { fixed: 9 }),
        });
        // 50% for the coat, and none for the hat: 5% × 1.5 in whole percent, and 5%.
        expect(getStats(content, hero).movementSpeed).toBeCloseTo(0.13);
        const total = listSources(content, hero, 'movementSpeed');
        expect(total.map(({ value }) => value)).toEqual([0.08, 0.05]);
    });

    it('leaves an affix whose needs aren’t met without any effect', () => {
        const main = make(1, 'foil', { bold: 50 });
        const { hero } = wearing({ main });
        expect(getStats(content, hero).health).toBe(50);
        expect(isHolding(content, hero, main, 'bold')).toBe(true);
        hero.inventory = { bag: [], worn: { main, off: shield } };
        expect(getStats(content, hero).health).toBe(0);
        expect(isHolding(content, hero, main, 'bold')).toBe(false);
    });

    it('is nothing for an item that isn’t worn', () => {
        const { hero } = wearing({ main: make(1, 'foil', { bold: 50 }) });
        const coat = make(2, 'coat', { steady: 10 });
        const rolled = { id: 'steady', value: 10 };
        expect(getAffixValue(content, hero, coat, rolled)).toEqual({ value: 10, power: 0 });
    });
});
