import { expect, it } from 'vitest';
import { coverWith, layDecks } from './deckLayout.ts';

it('places what stands on a deck from its middle, and turns it along', () => {
    const { decks, props, entities, actors } = layDecks([
        {
            at: [10, 5],
            size: [8, 6],
            turn: 90,
            props: [['crate', 2, 0]],
            entities: [['stone', 0, 1, -90]],
            actors: [['clerk', 0, 0, 45]],
        },
        { at: [0, 0], size: [4, 4], props: [['crate', 1, 1]] },
    ]);
    expect(decks).toEqual([
        { position: { x: 10, y: 5 }, width: 8, depth: 6, turn: Math.PI / 2 },
        { position: { x: 0, y: 0 }, width: 4, depth: 4, turn: 0 },
    ]);
    // Counterclockwise as seen from above: what was east of the middle is north of it.
    expect(props[0]?.position.x).toBeCloseTo(10);
    expect(props[0]?.position.y).toBeCloseTo(3);
    expect(props[0]?.turn).toBeCloseTo(Math.PI / 2);
    expect(props[1]).toEqual({ kind: 'crate', position: { x: 1, y: 1 }, turn: 0 });
    // What was south of it is east of it.
    expect(entities[0]?.position.x).toBeCloseTo(11);
    expect(entities[0]?.position.y).toBeCloseTo(5);
    expect(entities[0]?.turn).toBeCloseTo(0);
    expect(actors[0]?.turn).toBeCloseTo((135 / 180) * Math.PI);
});

it('covers a deck to its edges, and no further', () => {
    const xs = (width: number) => coverWith('plank', 6, [width, 6]).map(([, x]) => x);
    expect(xs(12)).toEqual([-3, 3]);
    expect(xs(13)).toEqual([-3.5, 0, 3.5]);
    expect(xs(5)).toEqual([0]);
});
