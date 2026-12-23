import { expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import type { ShelfItem } from '../../sim/trading.ts';
import { getClothesSold } from './clothesSold.ts';

const piece = { icon: '', shape: ['#'] };
const weapon = {
    kind: 'axe',
    fights: 'melee',
    power: 'attack',
    damage: { min: 1, max: 1 },
} as const;
const content = {
    ...{ actors: {}, skills: {}, room: { width: 1, height: 1 } },
    items: {
        hat: { ...piece, name: 'Hat', wornOn: 'head', wornModel: { name: 'pointedHat', color: 1 } },
        cap: { ...piece, name: 'Cap', wornOn: 'head', wornModel: { name: 'crown', color: 2 } },
        socks: {
            ...{ ...piece, name: 'Socks', wornOn: ['hooves', 'feet'] },
            wornModel: { name: 'shoes', color: 3 },
        },
        ring: { ...piece, name: 'Ring', wornOn: 'waist' },
        bags: {
            ...piece,
            name: 'Bags',
            wornOn: 'back',
            wornModel: { name: 'saddlebags', color: 4 },
        },
        axe: {
            ...piece,
            name: 'Axe',
            wornOn: 'hand',
            wornModel: { name: 'axe', color: 5 },
            weapon,
        },
    },
} satisfies Content;
const hatter = {
    interact: {
        ...{ name: 'Hatter', greeting: 'Yes?' },
        offers: [{ label: 'Hats?', opens: 'shop', shop: 'hats' }],
    },
} as const;

let ids = 1;
const put = (kind: string, from: ShelfItem['from']): ShelfItem => ({
    ...{ item: { id: ids++, kind }, x: 0, y: 0, turns: 0, price: 1, from },
});
const listWorn = (shelf: readonly ShelfItem[], shop = 'hats') =>
    getClothesSold(content, hatter, { shelves: { [shop]: shelf } }).map(({ name, slot }) => [
        name,
        slot,
    ]);

it('puts on what the player sold them, the last for each place, and nothing of their own stock', () => {
    const sold = [put('hat', 'player'), put('socks', 'player'), put('cap', 'player')];
    expect(listWorn([...sold, put('hat', 'shop'), put('hat', 'bet')])).toEqual([
        ['crown', 'head'],
        ['shoes', 'feet'],
    ]);
    expect(listWorn(sold.slice(0, 1))).toEqual([['pointedHat', 'head']]);
});

it('leaves what they have no place for, or was sold to someone else', () => {
    expect(listWorn(['ring', 'bags', 'axe'].map((kind) => put(kind, 'player')))).toEqual([]);
    expect(listWorn([put('hat', 'player')], 'shoes')).toEqual([]);
    expect(getClothesSold(content, hatter, undefined)).toEqual([]);
    expect(getClothesSold(content, {}, { shelves: { hats: [put('hat', 'player')] } })).toEqual([]);
});
