import { expect, it } from 'vitest';
import { findRoom, getWornItems } from '../sim/inventory.ts';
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

it.each(shops)('asks clearly more than it pays at %s', (_, { stock }) => {
    for (const rarity of [0, 1, 3, 5]) {
        for (const level of [1, 2, 3, 10]) {
            const affixes = Array.from({ length: rarity }, () => ({ id: 'any', value: 1 }));
            const item = { id: 1, kind: 'pointedHat', level, affixes };
            if (stock)
                expect(getBuyingPrice(trade, stock, item)).toBeGreaterThanOrEqual(
                    2 * getSellingPrice(content, item),
                );
        }
    }
});

it('always has all of its stock, and room for anything next to it', () => {
    const world = createWorld(1);
    for (let time = 0; time < 100; time++) {
        const shelves = rollShelves(content, world);
        for (const [name, { stock }] of shops) {
            const shelf = shelves[name] ?? [];
            expect(shelf).toHaveLength(stock?.count ?? 0);
            for (const kind of Object.keys(content.items))
                expect(findRoom(content, 'shelf', shelf, { id: -1, kind }), kind).toBeDefined();
        }
    }
});

it.each(Object.keys(content.classes))('pays nothing for what a new %s has', (kind) => {
    const { inventory } = spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
    const worn = inventory ? getWornItems(inventory) : [];
    expect(worn.length).toBeGreaterThan(0);
    expect(worn.map((item) => getSellingPrice(content, item))).toEqual(worn.map(() => 0));
});
