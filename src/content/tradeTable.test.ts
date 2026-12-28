import { expect, it } from 'vitest';
import { isUnique, listTiers, rollItem } from '../sim/affixes.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { listBets, rollBet } from '../sim/gambling.ts';
import { isGrown } from '../sim/grownItems.ts';
import type { ItemDef } from '../sim/items.ts';
import { getDropWeight, getItemDef } from '../sim/items.ts';
import { getItemWorth } from '../sim/itemWorth.ts';
import { createRng } from '../sim/rng.ts';
import { getWornItems } from '../sim/inventory.ts';
import { getStyle, isLoved, pickClothes } from '../sim/merchantClothes.ts';
import { rollShelves } from '../sim/shopStock.ts';
import { getBuyingPrice, getSellingPrice } from '../sim/trading.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { getTalk } from '../sim/entities.ts';
import { FIRST_LEVELS, HIGHER_LEVELS } from './defineHigherBase.ts';
import { dropTable } from './dropTable.ts';
import { content } from './gameContent.ts';

const { trade } = content;
const shops = Object.entries(trade.shops);
const RIFT_LEVELS = Array.from({ length: 10 }, (_, index) => index + 1);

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
                expect(getBuyingPrice(content, deal, item)).toBeGreaterThanOrEqual(
                    2 * getSellingPrice(content, item),
                );
        }
    }
});

it.each(RIFT_LEVELS)(
    'has room for all of its stock, which can drop there, at rift level %i',
    (level) => {
        const world = { ...createWorld(1), completedRiftLevel: level - 1 };
        for (let time = 0; time < 20; time++) {
            const shelves = rollShelves(content, world, {});
            for (const [name, shop] of shops) {
                const shelf = shelves[name] ?? [];
                const goods = shelf.filter(({ from }) => from !== 'supply');
                for (const { item } of goods) {
                    const { kind, level: own = 0 } = item;
                    const def = getItemDef(content, kind);
                    expect(getDropWeight(def, own), kind).toBeGreaterThan(0);
                    expect(own - level, kind).toBeGreaterThanOrEqual(0);
                    expect(own - level, kind).toBeLessThanOrEqual(dropTable.higherLevels.length);
                }
                const count =
                    'bets' in shop ? listBets(content, level).length : (shop.stock?.count ?? 0);
                const supplies = Object.keys('supplies' in shop ? shop.supplies : {});
                expect(shelf, name).toHaveLength(count + supplies.length);
            }
        }
    },
);

/** What a shop varies: the kinds of weapon, and the places where clothes are worn. */
const listGroups = ({ weapon, wornOn }: ItemDef): string[] =>
    weapon ? [weapon.kind] : [wornOn].flat();

it.each(
    shops.flatMap(([name, shop]) =>
        'stock' in shop && shop.stock ? [{ name, stock: shop.stock }] : [],
    ),
)(
    'has something of everything that it sells at $name, and not too much of any',
    ({ name, stock }) => {
        for (const level of [1, FIRST_LEVELS.to, HIGHER_LEVELS.from, 10]) {
            const groups = new Set(
                Object.values(content.items as Record<string, ItemDef>)
                    .filter(
                        (def) =>
                            !isUnique(def) && getDropWeight(def, level) > 0 && stock.sells(def),
                    )
                    .flatMap(listGroups),
            );
            for (let seed = 0; seed < 15; seed++) {
                const world = { ...createWorld(seed), completedRiftLevel: level - 1 };
                const shelf = rollShelves(content, world, {})[name] ?? [];
                const found = shelf.map(({ item }) => listGroups(getItemDef(content, item.kind)));
                // What fits deer and people counts for both.
                const seen = new Set(found.flat());
                expect(seen.size).toBeGreaterThanOrEqual(Math.min(groups.size, stock.count));
                for (const group of groups)
                    expect(found.filter((one) => one.includes(group)).length).toBeLessThanOrEqual(
                        3,
                    );
            }
        }
    },
);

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
        expect(getStyle(content, world, clothes, name), name).toBe(1);
    }
    for (let time = 0; time < 20; time++) {
        const shelves = rollShelves(content, world, clothes);
        for (const [name, shop] of shops) {
            if (!('stock' in shop) || !shop.stock) continue;
            expect(shelves[name], name).toHaveLength(shop.stock.dressedUp?.count ?? 0);
        }
    }
});

it('takes bets on every weapon and on every place for clothes, which can all turn out well', () => {
    const { bets } = trade.shops.gambler;
    const defs = Object.entries(content.items).filter(([kind]) => !isGrown(content, kind));
    const kinds = listBets(content, 1);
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
    const [on] = listBets(content, 1);
    if (on === undefined) throw new Error('Nothing to bet on');
    let [paid, got] = [0, 0];
    for (let time = 0; time < 2000; time++) {
        const bet = { id: 1, kind: on, level: 5 };
        paid += getBuyingPrice(content, bets, bet);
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

/** Where shopkeepers wear things, as in `merchantClothes.ts`. */
const PLACES = ['head', 'torso', 'waist', 'hands', 'legs', 'feet'];
const defs: [string, ItemDef][] = Object.entries(content.items);

it.each(Object.keys(content.trade.shops))(
    'drops something that %s loves for every place, at every item level',
    (shop) => {
        const missing = RIFT_LEVELS.flatMap((level) =>
            PLACES.filter(
                (place) =>
                    !defs.some(
                        ([kind, def]) =>
                            [def.wornOn].flat().includes(place) &&
                            def.wornModel &&
                            getDropWeight(def, level) > 0 &&
                            isLoved(content, shop, { id: 1, kind }),
                    ),
            ).map((place) => `${place} at ${level}`),
        );
        expect(missing).toEqual([]);
    },
);

const affixes: [string, AffixDef][] = Object.entries(content.affixes);

it.each(RIFT_LEVELS)(
    'makes an item of level %i worth more with every affix, and with every better roll of it',
    (level) => {
        const worthWith = (...rolled: { id: string; value: number }[]) =>
            getItemWorth(content, { kind: 'softBoots', level, affixes: rolled });
        const other = { id: 'any', value: 1 };
        for (const [id, def] of affixes) {
            const values = listTiers(def, level)
                .toReversed()
                .flatMap(({ min, max }) =>
                    Array.from({ length: max - min + 1 }, (_, index) => min + index),
                );
            for (const before of [[], [other], [other, other, other]]) {
                let last = worthWith(...before);
                for (const value of values) {
                    const worth = worthWith(...before, { id, value });
                    expect(worth, `${id} ${value}`).toBeGreaterThan(last);
                    last = worth;
                }
            }
        }
    },
);

it('has affixes that really roll multiply worth by about the average', () => {
    const { average } = trade.worth.affix;
    const rng = createRng(1);
    const worn = defs.filter(([, def]) => !isUnique(def) && !def.memento);
    let [sum, count] = [0, 0];
    for (const level of RIFT_LEVELS)
        for (const [kind, def] of worn) {
            if (getDropWeight(def, level) === 0) continue;
            const { affixes: rolled = [] } = rollItem(content, kind, level, 'legendary', rng);
            const common = getItemWorth(content, { kind, level });
            for (const one of rolled) {
                sum += getItemWorth(content, { kind, level, affixes: [one] }) / common;
                count++;
            }
        }
    expect(Math.abs(sum / count - average)).toBeLessThan(0.04);
});
