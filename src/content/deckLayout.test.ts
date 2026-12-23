import { expect, it } from 'vitest';
import { layDecks } from './deckLayout.ts';

it('places what stands on a deck from its middle, and turns it along', () => {
    const { decks, props, entities, actors } = layDecks(
        [
            {
                at: [10, 5],
                size: [8, 6],
                turn: 90,
                surface: 'metal',
                props: [['crate', 2, 0]],
                entities: [['stone', 0, 1, -90]],
                actors: [['clerk', 0, 0, 45]],
            },
            { at: [0, 0], size: [4, 4], surface: 'wood', props: [['crate', 1, 1]] },
        ],
        { at: [1, 0], props: [['buoy', 2, 3]] },
    );
    expect(decks).toEqual([
        { position: { x: 10, y: 5 }, width: 8, depth: 6, turn: Math.PI / 2, surface: 'metal' },
        { position: { x: 0, y: 0 }, width: 4, depth: 4, turn: 0, surface: 'wood' },
    ]);
    // Counterclockwise as seen from above: what was east of the middle is north of it.
    expect(props[0]?.position.x).toBeCloseTo(10);
    expect(props[0]?.position.y).toBeCloseTo(3);
    expect(props[0]?.turn).toBeCloseTo(Math.PI / 2);
    expect(props[1]).toEqual({ kind: 'crate', position: { x: 1, y: 1 }, turn: 0, scale: 1 });
    // Belongs to no deck.
    expect(props[2]).toEqual({ kind: 'buoy', position: { x: 3, y: 3 }, turn: 0, scale: 1 });
    // What was south of it is east of it.
    expect(entities[0]?.position.x).toBeCloseTo(11);
    expect(entities[0]?.position.y).toBeCloseTo(5);
    expect(entities[0]?.turn).toBeCloseTo(0);
    expect(actors[0]?.turn).toBeCloseTo((135 / 180) * Math.PI);
});

it('makes all of it larger at once, and single things on top of that', () => {
    const plan = {
        at: [10, 5],
        size: [8, 6],
        surface: 'wood',
        props: [['crate', 2, 1, 0, 1.5]],
    } as const;
    const { decks, props } = layDecks([plan], { at: [0, 0] }, 2);
    expect(decks).toEqual([
        { position: { x: 20, y: 10 }, width: 16, depth: 12, turn: 0, surface: 'wood' },
    ]);
    expect(props).toEqual([{ kind: 'crate', position: { x: 24, y: 12 }, turn: 0, scale: 3 }]);
});
