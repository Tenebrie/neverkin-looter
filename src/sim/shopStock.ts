import { isUnique, rollItem } from './affixes.ts';
import type { Rarity } from './affixes.ts';
import type { Content } from './content.ts';
import type { BetTable } from './gambling.ts';
import { listBets, listSlots } from './gambling.ts';
import type { ItemDef } from './items.ts';
import { getDropWeight } from './items.ts';
import { findRoom } from './inventory.ts';
import { getItemLevel, pickByWeight, rollItemLevel } from './monsterDrops.ts';
import { getNextRiftLevel } from './rift.ts';
import type { ShelfItem, Shelves, ShopDef, ShopStock } from './trading.ts';
import { getBuyingPrice } from './trading.ts';
import type { Rng } from './rng.ts';
import type { World } from './world.ts';
import type { Account } from './accounts.ts';
import { blend, blendRarities, getStyle, keepClothes } from './merchantClothes.ts';

/** What an item counts as when a shop varies its stock: the kind of weapon, or every place where it is worn. */
const listGroups = (def: ItemDef): readonly string[] =>
    def.weapon ? [def.weapon.kind] : listSlots(def);

/** How many of one group a shop has at most, unless it has too few groups for that. */
const MOST_OF_GROUP = 3;

/**
 * Rolls so many kinds of item by their weights. Every group comes up once before any does again, in any order,
 * and none more than `MOST_OF_GROUP` times if the others can make up for it.
 */
function rollKinds(
    rng: Rng,
    goods: readonly { kind: string; weight: number; groups: readonly string[] }[],
    count: number,
): string[] {
    const counts = new Map(goods.flatMap(({ groups }) => groups.map((group) => [group, 0])));
    const most = Math.max(MOST_OF_GROUP, Math.ceil(count / counts.size));
    const countOf = (group: string) => counts.get(group) ?? 0;
    const kinds: string[] = [];
    while (kinds.length < count) {
        const missing = [...counts.keys()].filter((group) => countOf(group) === 0);
        const next = pickByWeight(
            rng,
            missing.map((group) => [group, 1]),
        );
        const fitting = goods.filter(({ groups }) =>
            next === undefined
                ? groups.every((group) => countOf(group) < most)
                : groups.includes(next),
        );
        const choices = fitting.length > 0 ? fitting : goods;
        const picked = pickByWeight(
            rng,
            choices.map((one) => [one, one.weight]),
        );
        if (!picked) break;
        kinds.push(picked.kind);
        for (const group of picked.groups) counts.set(group, countOf(group) + 1);
    }
    return kinds;
}

/**
 * Rolls what a shop has. Something that there is no room for is left out. `style` is how well dressed the
 * shopkeeper is, see `getStyle`.
 */
function rollShelf(content: Content, world: World, stock: ShopStock, style: number): ShelfItem[] {
    const { trade, items = {} } = content;
    if (!trade) return [];
    const { rng } = world;
    const level = getItemLevel({ level: getNextRiftLevel(content, world) });
    const listGoods = (at: number) =>
        Object.entries(items).flatMap(([kind, def]) => {
            const weight = getDropWeight(def, at);
            const isSold = !isUnique(def) && weight > 0 && stock.sells(def);
            return isSold ? [{ kind, weight, groups: listGroups(def) }] : [];
        });
    const goods = listGoods(level);
    /** The same at a higher level, or something of the same group that has taken over there. */
    const findAt = (kind: string, at: number): string | undefined => {
        const usual = goods.find((one) => one.kind === kind);
        const higher = listGoods(at);
        if (higher.some((one) => one.kind === kind)) return kind;
        // Of exactly the same, so that there is still as much of every group.
        const others = higher.filter(({ groups }) => String(groups) === String(usual?.groups));
        return pickByWeight(
            rng,
            others.map((one) => [one.kind, one.weight]),
        );
    };
    const { dressedUp = stock } = stock;
    const rarities = Object.entries(blendRarities(stock.rarities, dressedUp.rarities, style)) as [
        Rarity,
        number,
    ][];
    const count = Math.round(blend(stock.count, dressedUp.count, style));
    const shelf: ShelfItem[] = [];
    for (const kind of rollKinds(rng, goods, count)) {
        const rarity = pickByWeight(rng, rarities);
        if (rarity === undefined) continue;
        const above = rollItemLevel(content.loot ?? {}, level, rng);
        const found = findAt(kind, above);
        const [sold, itemLevel] = found === undefined ? [kind, level] : [found, above];
        const item = { id: world.nextId++, ...rollItem(content, sold, itemLevel, rarity, rng) };
        const isEarly = !goods.some((one) => one.kind === sold);
        const markup = stock.markup * (isEarly ? (trade.early ?? 1) : 1);
        const spot = findRoom(content, 'shelf', shelf, item);
        const price = getBuyingPrice(content, { markup }, item);
        if (spot) shelf.push({ item, ...spot, price, from: 'shop' });
    }
    return shelf;
}

/** One of everything that a gambler takes bets on. */
function layOutBets(content: Content, world: World, bets: BetTable): ShelfItem[] {
    const { trade } = content;
    if (!trade) return [];
    const level = getItemLevel({ level: getNextRiftLevel(content, world) });
    const shelf: ShelfItem[] = [];
    for (const kind of listBets(content, level)) {
        const item = { id: world.nextId++, kind, level };
        const spot = findRoom(content, 'shelf', shelf, item);
        const price = getBuyingPrice(content, bets, item);
        if (spot) shelf.push({ item, ...spot, price, from: 'bet' });
    }
    return shelf;
}

/** What it has for now, and what it never runs out of. */
function fillShelf(content: Content, world: World, shop: ShopDef, style: number): ShelfItem[] {
    const shelf =
        'bets' in shop
            ? layOutBets(content, world, shop.bets)
            : shop.stock
              ? rollShelf(content, world, shop.stock, style)
              : [];
    for (const [kind, price] of Object.entries(shop.supplies ?? {})) {
        const item = { id: world.nextId++, kind };
        const spot = findRoom(content, 'shelf', shelf, item);
        if (spot) shelf.push({ item, ...spot, price, from: 'supply' });
    }
    return shelf;
}

/**
 * Rolls the shelves of every shop for one player, at the level of the next rift to complete, and by what
 * the shopkeepers have kept to wear.
 */
export const rollShelves = (content: Content, world: World, clothes: Account['clothes']): Shelves =>
    Object.fromEntries(
        Object.entries(content.trade?.shops ?? {}).map(([name, shop]) => [
            name,
            fillShelf(content, world, shop, getStyle(content, world, clothes, name)),
        ]),
    );

/** Gives every player new shelves. What they sold is gone from them, but for what shopkeepers wear. */
export function restockShops(content: Content, world: World): void {
    if (!world.accounts) return;
    world.accounts = Object.fromEntries(
        Object.entries(world.accounts).map(([id, account]) => {
            const clothes = keepClothes(content, account);
            return [id, { ...account, clothes, shelves: rollShelves(content, world, clothes) }];
        }),
    );
}
