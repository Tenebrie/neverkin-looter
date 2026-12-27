import { expect, it } from 'vitest';
import type { Content } from './content.ts';
import type { ItemDef } from './items.ts';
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

it('stays empty if nothing that it sells drops', () => {
    expect(roll(1, { count: 4, sells: ({ drop }) => drop === 0 })).toEqual([]);
});
