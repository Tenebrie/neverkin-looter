import { expect, it } from 'vitest';
import type { Content } from './content.ts';
import { findSoldSpot, listShelfPages } from './shelfPages.ts';
import type { ShelfItem } from './trading.ts';

const piece = { icon: '', wornOn: 'head' };
const content: Content = {
    room: { width: 10, height: 10 },
    actors: {},
    skills: {},
    items: {
        /** Takes half a page. */
        rug: { ...piece, name: 'Rug', shape: Array.from({ length: 6 }, () => '############') },
        ring: { ...piece, name: 'Ring', shape: ['#'] },
    },
};

let nextId = 1;
const put = (kind: string, from: ShelfItem['from'], x = 0, y = 0): ShelfItem => ({
    ...{ item: { id: nextId++, kind }, x, y, turns: 0, price: 1, from },
});
/** The shelf with these sold to it, one after the other. */
const sell = (shelf: readonly ShelfItem[], ...kinds: string[]): readonly ShelfItem[] =>
    kinds.reduce((now, kind) => {
        const one = put(kind, 'player');
        return [...now, { ...one, ...findSoldSpot(content, now, one.item) }];
    }, shelf);
const listSold = (shelf: readonly ShelfItem[]) =>
    listShelfPages(content, shelf).sold.map((page) => page.map(({ item }) => item.kind));

it('keeps what was sold or given back apart from the goods', () => {
    const [stock, bet] = [put('rug', 'shop'), put('ring', 'bet', 0, 6)];
    const shelf = [stock, bet, put('ring', 'returned')];
    expect(listShelfPages(content, shelf)).toEqual({ goods: [stock, bet], sold: [[shelf[2]]] });
    // Its first page is empty as far as the goods are concerned.
    expect(findSoldSpot(content, [stock, bet], put('ring', 'player').item)).toEqual({
        ...{ x: 0, y: 0, turns: 0 },
    });
});

it('adds a page once the ones before are full, and fills gaps in those first', () => {
    const shelf = sell([], 'rug', 'rug', 'rug', 'ring', 'rug');
    expect(listSold(shelf)).toEqual([['rug', 'rug'], ['rug', 'ring'], ['rug']]);
    // The first rug is bought back, so the next one that lay where it did takes its place.
    const left = shelf.slice(1);
    expect(listSold(left)).toEqual([
        ['rug', 'rug'],
        ['ring', 'rug'],
    ]);
    expect(listSold(left.slice(0, 1))).toEqual([['rug']]);
    expect(listSold([])).toEqual([]);
});

it('puts everything on exactly one page, where nothing overlaps, however it is bought back', () => {
    let shelf = sell([], ...Array.from({ length: 40 }, (_, index) => (index % 3 ? 'ring' : 'rug')));
    for (let step = 0; shelf.length > 0; step = (step + 7) % 11) {
        const { sold } = listShelfPages(content, shelf);
        expect(
            sold
                .flat()
                .map(({ item }) => item.id)
                .sort(),
        ).toEqual(shelf.map(({ item }) => item.id).sort());
        for (const page of sold) {
            const cells = page.flatMap(({ item, x, y }) =>
                item.kind === 'ring'
                    ? [y * 12 + x]
                    : Array.from({ length: 72 }, (_, cell) => y * 12 + cell),
            );
            expect(new Set(cells).size).toBe(cells.length);
        }
        const gone = shelf[step % shelf.length];
        shelf = shelf.filter((one) => one !== gone);
        if (step % 5 === 1) shelf = sell(shelf, 'ring').slice(1);
    }
});

it('takes a shelf from before there were pages, with sold things in gaps between the goods', () => {
    const shelf = [
        ...[put('rug', 'shop'), put('ring', 'player', 0, 6), put('ring', 'shop', 1, 6)],
        put('ring', 'returned', 2, 6),
    ];
    const { goods, sold } = listShelfPages(content, shelf);
    expect(goods).toEqual([shelf[0], shelf[2]]);
    expect(sold).toEqual([[shelf[1], shelf[3]]]);
});
