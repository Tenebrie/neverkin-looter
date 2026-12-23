import { expect, it } from 'vitest';
import { isUnique } from '../sim/affixes.ts';
import { listBets, rollBet } from '../sim/gambling.ts';
import { getItemDef } from '../sim/items.ts';
import { findRoom, getWornItems } from '../sim/inventory.ts';
import { getStyle, pickClothes } from '../sim/merchantClothes.ts';
import { rollShelves } from '../sim/shopStock.ts';
import { getBuyingPrice, getSellingPrice } from '../sim/trading.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { getTalk } from '../sim/entities.ts';
import { content } from './gameContent.ts';

const { trade } = content;
const shops = Object.entries(trade.shops);

it('has someone in the town for every shop', () => {
    const people = (content.room.entities ?? []).flatMap(({ kind }) => {
        const def = Object.entries(content.entities).find(([name]) => name === kind)?.[1];
        return def ? (getTalk(def)?.offers ?? []) : [];
    });
    const offered = people.flatMap((offer) =>
        'opens' in offer && offer.opens === 'shop' ? [offer.shop] : [],
    );
    expect(offered.sort()).toEqual(shops.map(([name]) => name).sort());
});

it.each(shops)('asks clearly more than it pays at %s', (_, shop) => {
    const deal = 'bets' in shop ? shop.bets : shop.stock;
    for (const rarity of [0, 1, 3, 5]) {
        for (const level of [1, 2, 3, 10]) {
            const affixes = Array.from({ length: rarity }, () => ({ id: 'any', value: 1 }));
            const item = { id: 1, kind: 'pointedHat', level, affixes };
            if (deal)
                expect(getBuyingPrice(trade, deal, item)).toBeGreaterThanOrEqual(
                    2 * getSellingPrice(content, item),
                );
        }
    }
});

it('always has all of its stock, and room for anything next to it', () => {
    const world = createWorld(1);
    for (let time = 0; time < 100; time++) {
        const shelves = rollShelves(content, world, {});
        for (const [name, shop] of shops) {
            const shelf = shelves[name] ?? [];
            const count = 'bets' in shop ? listBets(content).length : (shop.stock?.count ?? 0);
            expect(shelf).toHaveLength(count);
            for (const kind of Object.keys(content.items))
                expect(findRoom(content, 'shelf', shelf, { id: -1, kind }), kind).toBeDefined();
        }
    }
});

it('has room for all of it with the best dressed shopkeepers, who can love something for every place', () => {
    const world = createWorld(1);
    const clothes = Object.fromEntries(
        shops.map(([name, shop]) => {
            const loved = Object.entries(content.items).filter(([kind, def]) =>
                shop.loves?.(def, kind),
            );
            const all = loved.map(([kind], id) => ({ id: -id - 1, kind, level: 1 }));
            return [name, pickClothes(content, name, all).map(({ item }) => item)];
        }),
    );
    for (const [name] of shops) {
        expect(clothes[name], name).toHaveLength(6);
        expect(getStyle(content, world, { clothes, shelves: {} }, name), name).toBe(1);
    }
    for (let time = 0; time < 100; time++) {
        const shelves = rollShelves(content, world, clothes);
        for (const [name, shop] of shops) {
            if (!('stock' in shop) || !shop.stock) continue;
            expect(shelves[name]).toHaveLength(shop.stock.dressedUp?.count ?? 0);
            for (const kind of Object.keys(content.items))
                expect(
                    findRoom(content, 'shelf', shelves[name] ?? [], { id: -1, kind }),
                    kind,
                ).toBeDefined();
        }
    }
});

it('takes bets on every weapon and on every place for clothes, which can all turn out well', () => {
    const { bets } = trade.shops.gambler;
    const defs = Object.entries(content.items);
    const kinds = listBets(content);
    const slots = new Set(defs.flatMap(([, { wornOn }]) => [wornOn].flat()));
    const taken = kinds.flatMap((kind) => [getItemDef(content, kind).wornOn].flat());
    expect(new Set(taken)).toEqual(slots);
    const clothes = kinds.filter((kind) => !getItemDef(content, kind).weapon);
    const worn = clothes.flatMap((kind) => [getItemDef(content, kind).wornOn].flat());
    expect(Object.keys(bets.names).sort()).toEqual(worn.sort());
    const world = createWorld(1);
    for (const kind of kinds)
        for (const unique of [0, 1])
            for (let time = 0; time < 20; time++) {
                const won = rollBet(content, world.rng, { ...bets, unique }, { kind, level: 1 });
                expect(getSellingPrice(content, { id: 1, ...won })).toBeGreaterThan(0);
                const def = getItemDef(content, won.kind);
                expect([won.kind, isUnique(def)]).toEqual([won.kind, unique === 1]);
            }
});

it('keeps more scrap than it gives back, over many bets', () => {
    const { bets } = trade.shops.gambler;
    const world = createWorld(1);
    const [on] = listBets(content);
    if (on === undefined) throw new Error('Nothing to bet on');
    let [paid, got] = [0, 0];
    for (let time = 0; time < 2000; time++) {
        const bet = { kind: on, level: 5 };
        paid += getBuyingPrice(trade, bets, bet);
        got += getSellingPrice(content, { id: 1, ...rollBet(content, world.rng, bets, bet) });
    }
    expect(got).toBeLessThan(paid / 3);
});

it.each(Object.keys(content.classes))('pays nothing for what a new %s has', (kind) => {
    const { inventory } = spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
    const worn = inventory ? getWornItems(inventory) : [];
    expect(worn.length).toBeGreaterThan(0);
    expect(worn.map((item) => getSellingPrice(content, item))).toEqual(worn.map(() => 0));
});
