import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ImplicitDef } from './affixes.ts';
import { defineAffix, getRarity } from './affixes.ts';
import type { Content } from './content.ts';
import type { Inventory } from './inventory.ts';
import type { Item } from './items.ts';
import { createSimulation } from './simulation.ts';
import { getStats, isHolding } from './stats.ts';
import type { WeaponDef } from './weapons.ts';
import { createWorld, spawnActor } from './world.ts';
import { countPieces, getWornState, listWornAffixes } from './wornAffixes.ts';

const slot = (name: string, takes = name) => ({
    ...{ name, label: name, takes, at: { x: 0, y: 0 }, size: { width: 2, height: 2 } },
});
const weapon: WeaponDef = {
    ...{ kind: 'blade', fights: 'melee', power: 'attack' },
    damage: { min: 1, max: 1 },
};
const piece = (wornOn: string, outfit?: string) => ({
    ...{ name: wornOn, icon: '', shape: ['#'], wornOn },
    ...(outfit !== undefined && { outfit }),
});

/** The values that a reaction saw. */
let heard: number[] = [];

const implicits: Record<string, ImplicitDef> = {
    fists: {
        name: 'Fists',
        pieces: 3,
        when: {
            text: '{stat}',
            holds: ({ isUnarmed }) => isUnarmed,
            stats: (value) => ({ attackDamage: value }),
        },
    },
    counting: {
        name: 'Counting',
        pieces: 3,
        state: { count: 0 },
        transient: true,
        react: {
            update({ value, state }) {
                heard.push(value);
                (state as { count: number }).count++;
            },
        },
    },
    kicks: { name: 'Kicks', pieces: 4, stats: (value) => ({ attackDamage: value }) },
    pouches: { name: 'Pouches', pieces: 1, stats: (value) => ({ spellPower: value }) },
};
const content: Content = {
    room: { width: 20, height: 20 },
    skills: {},
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
            skills: [],
            body: {
                slots: [
                    ...['hands', 'head', 'chest', 'belt'].map((name) => slot(name)),
                    ...[slot('front', 'hoof'), slot('hind', 'hoof')],
                    ...[slot('main', 'hand'), slot('off', 'hand')],
                ],
                size: { width: 4, height: 4 },
            },
        },
    },
    forms: {
        bird: {
            ...{ name: 'Bird', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
            ...{ skills: [], slots: [slot('head')], size: { width: 1, height: 1 } },
            model: { name: 'honse', color: 0, height: 1 },
        },
    },
    items: {
        gloves: { ...piece('hands', 'Smith’s'), implicit: { id: 'fists', value: 20 } },
        helmet: { ...piece('head', 'Smith’s'), implicit: { id: 'counting', value: 3 } },
        coat: piece('chest', 'Smith’s'),
        // What takes over from it at higher levels.
        laterCoat: { ...piece('chest', 'Smith’s'), dropLevels: { from: 21 } },
        belt: { ...piece('belt', 'Smith’s'), implicit: { id: 'pouches', value: 3 } },
        hoofCaps: piece('hoof', 'Smith’s'),
        spurs: { ...piece('hoof', 'Smith’s'), implicit: { id: 'kicks', value: 5 } },
        otherCoat: piece('chest', 'Baker’s'),
        plainBelt: piece('belt'),
        beak: { ...piece('head'), turnsInto: 'bird' },
        knife: { ...piece('hand'), weapon },
        greatsword: { ...piece('hand'), weapon, fills: 2 },
        shield: piece('hand'),
    },
    affixes: {
        bold: defineAffix({
            ...{ name: 'Bold', kind: 'prefix', family: 'bold', rollsOn: {} },
            tiers: [{ level: 1, min: 100, max: 100 }],
            power: [{ text: '{power}', to: 'thisItem', share: (value) => value / 100 }],
        }),
    },
    implicits,
};

/** Wears one of each kind, in the slot by its name. */
function wear(kinds: Record<string, string>, level = 6) {
    const world = createWorld();
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const worn = Object.fromEntries(
        Object.entries(kinds).map(([name, kind], index): [string, Item] => [
            name,
            { id: index + 1, kind, level },
        ]),
    );
    hero.inventory = { bag: [], worn };
    return { world, hero, worn };
}
const damageIn = (kinds: Record<string, string>, level?: number) =>
    getStats(content, wear(kinds, level).hero).attackDamage;

const SET = { hands: 'gloves', chest: 'coat', belt: 'belt' };

describe('an implicit', () => {
    it('works with as many pieces as it says, whichever the others are, and not with fewer', () => {
        expect(damageIn(SET)).toBe(20);
        expect(damageIn({ hands: 'gloves', head: 'helmet', belt: 'belt' })).toBe(20);
        expect(damageIn({ ...SET, head: 'helmet' })).toBe(20);
        expect(damageIn({ hands: 'gloves', chest: 'coat' })).toBe(0);
        expect(damageIn({ hands: 'gloves' })).toBe(0);
        // Without its own piece, the others do nothing.
        expect(damageIn({ chest: 'coat', belt: 'belt', front: 'hoofCaps' })).toBe(0);
    });

    it('counts neither other outfits nor what belongs to none', () => {
        expect(damageIn({ ...SET, chest: 'otherCoat' })).toBe(0);
        expect(damageIn({ ...SET, belt: 'plainBelt' })).toBe(0);
    });

    it('counts every base of its outfit, and gives the same at every item level', () => {
        expect(damageIn({ ...SET, chest: 'laterCoat' })).toBe(20);
        expect(damageIn(SET, 1)).toBe(20);
        expect(damageIn(SET, 30)).toBe(20);
    });

    it('counts each pair of hooves as a piece', () => {
        const { hero, worn } = wear({ hands: 'gloves', front: 'hoofCaps', hind: 'hoofCaps' });
        expect(countPieces(content, hero, worn['hands']!)).toBe(3);
        expect(getStats(content, hero).attackDamage).toBe(20);
    });

    it('counts its own piece also while that is off, for what wearing it would come to', () => {
        const { hero } = wear({ chest: 'coat' });
        expect(countPieces(content, hero, { id: 99, kind: 'gloves' })).toBe(2);
        expect(countPieces(content, hero, { id: 99, kind: 'plainBelt' })).toBe(1);
    });

    it('needs its own number of pieces, and adds up with the others of its outfit', () => {
        // The gloves work with three, and each pair of spurs only with four.
        expect(damageIn({ hands: 'gloves', front: 'spurs', hind: 'spurs' })).toBe(20);
        expect(damageIn({ ...SET, front: 'spurs' })).toBe(25);
        expect(damageIn({ ...SET, front: 'spurs', hind: 'spurs' })).toBe(30);
    });

    it('can need nothing but itself', () => {
        expect(getStats(content, wear({ belt: 'belt' }).hero).spellPower).toBe(3);
        expect(getStats(content, wear({ belt: 'belt', chest: 'otherCoat' }).hero).spellPower).toBe(
            3,
        );
    });

    it('stops as soon as one of them is taken off, and forgets what it remembered', async () => {
        const kinds = { head: 'helmet', chest: 'coat', belt: 'belt' };
        const { world, hero, worn } = wear(kinds);
        const simulation = createSimulation(content, world, strictHost);
        const input = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } };
        heard = [];
        await simulation.step(new Map([[hero.id, input]]));
        expect(heard).toEqual([3]);
        expect(worn['head']?.state?.affixes).toEqual({ counting: { count: 1 } });
        const item = { type: 'unequip', slot: 'belt' } as const;
        await simulation.step(new Map([[hero.id, { ...input, item }]]));
        heard = [];
        await simulation.step(new Map([[hero.id, input]]));
        expect(heard).toEqual([]);
        expect(hero.inventory?.worn['head']?.state?.affixes).toEqual({});
    });

    it('belongs to the base: no rarity, and no Affix Power', () => {
        const { hero, worn } = wear(SET);
        const gloves: Item = { ...worn['hands']!, affixes: [{ id: 'bold', value: 100 }] };
        hero.inventory = { bag: [], worn: { ...worn, hands: gloves } };
        expect(getRarity(gloves)).toBe('magic');
        const found = listWornAffixes(content, hero).find(({ id }) => id === 'fists');
        expect(found).toMatchObject({ value: 20, power: 0 });
    });

    it('does nothing in a form that wears none of it', () => {
        const { hero } = wear({ head: 'beak' });
        expect(listWornAffixes(content, hero)).toEqual([]);
        expect(getStats(content, hero).attackDamage).toBe(0);
    });
});

describe('unarmed', () => {
    const stateOf = (kinds: Record<string, string>, both?: Inventory['worn']) => {
        const { hero } = wear(kinds);
        if (both) hero.inventory = { bag: [], worn: both };
        return getWornState(content, hero).isUnarmed;
    };

    it('is without a weapon in any hand', () => {
        expect(stateOf({})).toBe(true);
        expect(stateOf({ off: 'shield' })).toBe(true);
        expect(stateOf({ main: 'knife' })).toBe(false);
        expect(stateOf({ off: 'knife' })).toBe(false);
        expect(stateOf({ main: 'knife', off: 'knife' })).toBe(false);
        const sword = { id: 9, kind: 'greatsword' };
        expect(stateOf({}, { main: sword, off: sword })).toBe(false);
    });

    it('is asked for besides the pieces', () => {
        for (const armed of [{ main: 'knife' }, { main: 'knife', off: 'knife' }]) {
            const { hero, worn } = wear({ ...SET, ...armed });
            expect(getStats(content, hero).attackDamage).toBe(0);
            expect(isHolding(content, hero, worn['hands']!, 'fists')).toBe(false);
        }
    });
});
