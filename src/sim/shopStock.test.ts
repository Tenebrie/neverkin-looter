import { expect, it } from 'vitest';
import type { Content } from './content.ts';
import type { ItemDef } from './items.ts';
import { getPowerFactor } from './powerCurve.ts';
import { rollShelves } from './shopStock.ts';
import type { ShopStock } from './trading.ts';
import { createWorld } from './world.ts';

const look = { icon: '', shape: ['#'] };
const weapon = (kind: string): ItemDef => ({
    ...{ ...look, name: kind, wornOn: 'hand', drop: 1 },
    weapon: { kind, fights: 'melee', power: 'attack', damage: { min: 1, max: 1 } },
});
const clothes = (wornOn: ItemDef['wornOn'], rest: Partial<ItemDef> = {}): ItemDef => ({
    ...{ ...look, name: 'Piece', wornOn, drop: 1 },
    ...rest,
});
/** Coats are nearly everything that drops, and there is only one hat. */
const items: Record<string, ItemDef> = {
    hat: clothes('head', { drop: 0.01 }),
    coat: clothes('torso', { drop: 100 }),
    jacket: clothes('torso', { drop: 100 }),
    boots: clothes('feet'),
    socks: clothes(['feet', 'hooves']),
    crown: clothes('crown', { react: {} }),
    lateBelt: clothes('waist', { dropLevels: { from: 5 } }),
    relic: clothes('neck', { drop: 0 }),
    axe: weapon('axe'),
    club: weapon('club'),
};

/** The kinds on the shelf of a shop that sells everything but weapons, or as `stock` says. */
function roll(seed: number, stock: Partial<ShopStock> & Pick<ShopStock, 'count'>): string[] {
    const content: Content = {
        ...{ room: { width: 10, height: 10 }, actors: {}, skills: {}, items },
        trade: {
            worth: { base: 1, affix: { worst: 2, average: 2, best: 2 }, unique: 0 },
            shops: {
                shop: {
                    name: 'Shop',
                    stock: {
                        sells: (def) => !def.weapon,
                        rarities: { common: 1, magic: 0, rare: 0, legendary: 0 },
                        ...{ markup: 1, ...stock },
                    },
                },
            },
        },
    };
    const { shop = [] } = rollShelves(content, createWorld(seed), {});
    return shop.map(({ item }) => item.kind);
}
const seeds = Array.from({ length: 60 }, (_, seed) => seed);
const countOf = (kinds: string[], ...wanted: string[]) =>
    kinds.filter((kind) => wanted.includes(kind)).length;

it('has something for every place, however rarely it drops, and the rest by weight', () => {
    const hats = seeds.map((seed) => {
        const kinds = roll(seed, { count: 8 });
        expect(kinds).toHaveLength(8);
        expect(countOf(kinds, 'hat')).toBeGreaterThanOrEqual(1);
        expect(countOf(kinds, 'boots', 'socks')).toBeGreaterThanOrEqual(1);
        // For hooves there is nothing else.
        expect(countOf(kinds, 'socks')).toBeGreaterThanOrEqual(1);
        expect(countOf(kinds, 'coat', 'jacket')).toBe(3);
        expect(countOf(kinds, 'crown', 'lateBelt', 'relic', 'axe', 'club')).toBe(0);
        return countOf(kinds, 'hat');
    });
    expect(Math.max(...hats)).toBeLessThanOrEqual(3);
});

it('has as many different places as fit, if it has room for few', () => {
    const seen = new Set<string>();
    for (const seed of seeds) {
        const kinds = roll(seed, { count: 2 });
        expect(kinds).toHaveLength(2);
        expect(countOf(kinds, 'coat', 'jacket')).toBeLessThanOrEqual(1);
        expect(countOf(kinds, 'hat')).toBeLessThanOrEqual(1);
        for (const kind of kinds) seen.add(kind);
    }
    expect([...seen].sort()).toEqual(['boots', 'coat', 'hat', 'jacket', 'socks']);
});

it('has every kind of weapon, and more of each than usual only if it needs that many', () => {
    const sells = (def: ItemDef) => def.weapon !== undefined;
    for (const seed of seeds) {
        for (const [count, most] of [
            [2, 1],
            [5, 3],
            [10, 5],
        ] as const) {
            const kinds = roll(seed, { count, sells });
            expect(kinds).toHaveLength(count);
            expect(countOf(kinds, 'axe')).toBeGreaterThanOrEqual(1);
            expect(countOf(kinds, 'club')).toBeGreaterThanOrEqual(1);
            expect(Math.max(countOf(kinds, 'axe'), countOf(kinds, 'club'))).toBeLessThanOrEqual(
                most,
            );
        }
    }
});

it('has some of what only drops at higher levels, for more', () => {
    const swords: Record<string, ItemDef> = {
        stick: { ...weapon('sword'), dropLevels: { from: 1, to: 2 } },
        sabre: { ...weapon('sword'), dropLevels: { from: 3 } },
        hat: clothes('head'),
    };
    const rollAt = (openRiftLevel: number) =>
        seeds.flatMap((seed) => {
            const world = createWorld(seed);
            const content: Content = {
                ...{ room: { width: 10, height: 10 }, actors: {}, skills: {}, items: swords },
                rift: {
                    ...{
                        portal: { kind: 'portal', position: { x: 0, y: 0 } },
                        arrival: { x: 0, y: 0 },
                    },
                    ...{ exit: 'exit', closeDelay: 1, levels: { highest: 10 } },
                    generate: () => {
                        throw new Error('Nobody enters it');
                    },
                },
                loot: {
                    ...{ ordinary: {}, ranks: {}, stepShare: 0, higherLevels: [0.3, 0.2] },
                    rarities: [
                        {
                            level: 1,
                            weights: { common: 1, magic: 0, rare: 0, legendary: 0 },
                            stepsUpTo: 'common',
                        },
                    ],
                },
                trade: {
                    worth: { base: 100, affix: { worst: 2, average: 2, best: 2 }, unique: 0 },
                    early: 3,
                    shops: {
                        shop: {
                            name: 'Shop',
                            stock: {
                                ...{ sells: () => true, count: 4, markup: 1 },
                                rarities: { common: 1, magic: 0, rare: 0, legendary: 0 },
                            },
                        },
                    },
                },
            };
            world.openRiftLevel = openRiftLevel;
            return rollShelves(content, world, {}).shop ?? [];
        });
    const early = rollAt(1);
    expect(new Set(early.map(({ item }) => item.kind))).toEqual(new Set(['stick', 'sabre', 'hat']));
    for (const { item, price } of early) {
        const { kind, level = 0 } = item;
        expect(kind === 'sabre').toBe(kind !== 'hat' && level >= 3);
        const usual = 100 * getPowerFactor(level);
        expect(price).toBe(Math.round(usual * (kind === 'sabre' ? 3 : 1)));
    }
    // Once it drops there anyway, it costs what it is worth.
    for (const { item, price } of rollAt(3)) {
        expect(item.kind).not.toBe('stick');
        expect(price).toBe(Math.round(100 * getPowerFactor(item.level ?? 1)));
    }
});

it('stays empty if nothing that it sells drops', () => {
    expect(roll(1, { count: 4, sells: ({ drop }) => drop === 0 })).toEqual([]);
});
