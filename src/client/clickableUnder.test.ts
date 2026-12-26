import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import { findClickableUnder } from './clickableUnder.ts';

const talk = { name: '', greeting: '', offers: [] };
const content: Content = {
    room: { width: 10, height: 10 },
    actors: {},
    skills: {},
    entities: {
        machine: { mindedBy: 'ada', interact: () => {} },
        ada: { interact: talk },
        bob: { interact: talk },
        chest: { interact: () => {} },
    },
};
const entities = ['machine', 'ada', 'bob', 'chest'].map((kind, id) => ({
    ...{ id, kind, position: { x: 0, y: 0 } },
}));
/** The machine is large, with people in front of its right side and beside it. */
const bounds = [
    { left: 0, top: 0, right: 300, bottom: 300 },
    { left: 200, top: 200, right: 220, bottom: 280 },
    { left: 260, top: 200, right: 280, bottom: 280 },
    { left: 500, top: 0, right: 600, bottom: 100 },
];
const findAt = (x: number, y: number) =>
    findClickableUnder(content, entities, { x, y }, (id) => bounds[id])?.kind;

it('finds people first, a little beside them too, and else what they mind, but nothing else', () => {
    expect(findAt(150, 150)).toBe('machine');
    expect(findAt(190, 240)).toBe('ada');
    expect(findAt(235, 240)).toBe('ada');
    expect(findAt(245, 240)).toBe('bob');
    // Around something large, there is no need to be generous.
    expect(findAt(310, 100)).toBeUndefined();
    expect(findAt(550, 50)).toBeUndefined();
});
