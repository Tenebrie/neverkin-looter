import { describe, expect, it } from 'vitest';
import { parseClientMessage } from '../../src/net/protocol.ts';

const image = 'data:image/jpeg;base64,/9j/4AAQ';
const report = { type: 'report', note: 'Stuck in a wall', image, client: { renderer: 'flat' } };

describe('input', () => {
    const still = { x: 0, y: 0 };
    const message = (input: object) =>
        JSON.stringify({ type: 'input', seq: 1, input: { move: still, aim: still, ...input } });

    it('carries what the player chose when using something', () => {
        expect(parseClientMessage(message({ interact: true, choice: 2 }))).toMatchObject({
            input: { interact: true, choice: 2 },
        });
    });

    it('carries the difficulty next to that, and is rejected with one that is no name', () => {
        const chosen = { interact: true, choice: 2 };
        const read = (difficulty: unknown) =>
            parseClientMessage(message({ ...chosen, difficulty }));
        expect(read('hard')).toMatchObject({ input: { ...chosen, difficulty: 'hard' } });
        for (const difficulty of [1, null, ['hard'], 'constructor', 'x'.repeat(100)])
            expect(read(difficulty)).toBeUndefined();
    });

    it('carries the ally that the player aims at, if it is an id', () => {
        expect(parseClientMessage(message({ ally: 7 }))).toMatchObject({ input: { ally: 7 } });
        for (const ally of [-1, 1.5, '7', null])
            expect(parseClientMessage(message({ ally }))).toBeUndefined();
    });

    it.each([-1, 1.5, '2', null])('is rejected with a choice of %j', (choice) => {
        expect(parseClientMessage(message({ interact: true, choice }))).toBeUndefined();
    });
});

describe('names', () => {
    const still = { x: 0, y: 0 };
    const unequip = (slot: unknown) =>
        JSON.stringify({
            type: 'input',
            seq: 1,
            input: { move: still, aim: still, item: { type: 'unequip', slot } },
        });

    it('can be those of slots and classes', () => {
        expect(parseClientMessage(unequip('waist'))).toMatchObject({
            input: { item: { type: 'unequip', slot: 'waist' } },
        });
        const chosen = { type: 'class', kind: 'hero' };
        expect(parseClientMessage(JSON.stringify(chosen))).toEqual(chosen);
    });

    it.each(['constructor', 'toString', '__proto__', 'x'.repeat(65), 3])(
        'cannot be %s, which no content has',
        (name) => {
            expect(parseClientMessage(unequip(name))).toBeUndefined();
            const chosen = { type: 'class', kind: name };
            expect(parseClientMessage(JSON.stringify(chosen))).toBeUndefined();
        },
    );
});

describe('trades', () => {
    const still = { x: 0, y: 0 };
    const parse = (item: object) =>
        parseClientMessage(
            JSON.stringify({ type: 'input', seq: 1, input: { move: still, aim: still, item } }),
        );

    const spot = { x: 1, y: 2, turns: 3 };
    it.each([
        { type: 'sell' },
        { type: 'buy', to: 'bag' },
        { type: 'buy', to: { type: 'put', into: 'bag', spot } },
        { type: 'buy', to: { type: 'wear', slot: 'head' } },
    ])('can be %j for one item at a shop, for the price it has', (how) => {
        const action = { ...how, item: 7, shop: 'market' };
        expect(parse({ ...action, price: 0 })).toMatchObject({ input: { item: action } });
        const parsed = parse({ ...action, price: 0 });
        expect(parsed?.type === 'input' && parsed.input.item).toEqual(action);
    });

    it.each([
        { type: 'sell', item: -1, shop: 'market' },
        { type: 'buy', item: 7, to: 'bag' },
        { type: 'buy', item: 7, shop: 'market' },
        { type: 'buy', item: 7, shop: 'constructor', to: 'bag' },
        { type: 'buy', item: 7, shop: 'market', to: { type: 'drop' } },
        { type: 'buy', item: 7, shop: 'market', to: { type: 'wear' } },
        { type: 'put', into: 'shelf', spot: { x: 0, y: 0, turns: 0 } },
    ])('refuses %j', (action) => {
        expect(parse(action)).toBeUndefined();
    });
});

describe('selling to something worn', () => {
    const still = { x: 0, y: 0 };
    const parse = (item: object) => {
        const input = { move: still, aim: still, item };
        const parsed = parseClientMessage(JSON.stringify({ type: 'input', seq: 1, input }));
        return parsed?.type === 'input' ? parsed.input.item : undefined;
    };

    it('names both items, and nothing of what it pays', () => {
        const action = { type: 'sellTo', item: 7, buyer: 8 };
        expect(parse({ ...action, price: 1000, gives: 'rich' })).toEqual(action);
        expect(parse({ type: 'sellTo', item: 7 })).toBeUndefined();
        expect(parse({ type: 'sellTo', buyer: 8 })).toBeUndefined();
        expect(parse({ ...action, item: -1 })).toBeUndefined();
        expect(parse({ ...action, buyer: 'theFence' })).toBeUndefined();
    });
});

describe('handing in', () => {
    const still = { x: 0, y: 0 };
    const parse = (item: object) => {
        const input = { move: still, aim: still, item };
        const parsed = parseClientMessage(JSON.stringify({ type: 'input', seq: 1, input }));
        return parsed?.type === 'input' ? parsed.input.item : undefined;
    };

    it('names one item, and nothing of what it gives', () => {
        const action = { type: 'handIn', item: 7 };
        expect(parse({ ...action, kind: 'crown', scrap: 1000 })).toEqual(action);
        expect(parse({ type: 'handIn' })).toBeUndefined();
        expect(parse({ type: 'handIn', item: 'crown' })).toBeUndefined();
    });
});

describe('votes on sounds', () => {
    const vote = { type: 'soundVote', sound: 'hit-swordCut1', verdict: 'out', comment: '' };

    it('accepts a sound and what to do about it, and nothing else', () => {
        expect(parseClientMessage(JSON.stringify({ ...vote, more: 1 }))).toEqual(vote);
    });

    it.each([
        ['another verdict', { ...vote, verdict: 'louder' }],
        ['no sound', { ...vote, sound: undefined }],
        ['a very long name', { ...vote, sound: 'x'.repeat(65) }],
        ['a very long comment', { ...vote, comment: 'x'.repeat(301) }],
        ['a comment that is no text', { ...vote, comment: 1 }],
    ])('rejects one with %s', (_case, message) => {
        expect(parseClientMessage(JSON.stringify(message))).toBeUndefined();
    });
});

describe('reports', () => {
    it('accepts a note, a JPEG and what the client says about itself', () => {
        expect(parseClientMessage(JSON.stringify(report))).toEqual(report);
    });

    it('leaves out anything else', () => {
        const extra = { ...report, world: { tick: 1 } };
        expect(parseClientMessage(JSON.stringify(extra))).toEqual(report);
    });

    it('accepts what the interface showed', () => {
        const shown = { ...report, ui: { open: ['inventory'], hitboxes: true } };
        expect(parseClientMessage(JSON.stringify(shown))).toEqual(shown);
    });

    it('accepts an empty note', () => {
        const empty = { ...report, note: '' };
        expect(parseClientMessage(JSON.stringify(empty))).toEqual(empty);
    });

    it.each([
        ['without a note', { ...report, note: undefined }],
        ['with a note that is not text', { ...report, note: 3 }],
        ['without a picture', { ...report, image: undefined }],
        ['with a picture that is not a JPEG', { ...report, image: 'data:image/png;base64,iVBO' }],
        ['with something other than a picture', { ...report, image: 'https://example.com/a.jpg' }],
        ['without the client', { ...report, client: undefined }],
        ['with a client that is not an object', { ...report, client: 'flat' }],
        ['with an interface that is not an object', { ...report, ui: 'inventory' }],
    ])('rejects one %s', (_case, message) => {
        expect(parseClientMessage(JSON.stringify(message))).toBeUndefined();
    });
});
