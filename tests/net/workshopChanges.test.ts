import { describe, expect, it } from 'vitest';
import type { Change } from '../../src/net/workshopChanges.ts';
import { parseWorkshopRequest } from '../../src/net/workshopChanges.ts';

const coat = { type: 'item', id: 'coat' } as const;
const sturdy = { type: 'affix', id: 'sturdy' } as const;
const tiers = [{ level: 1, min: 2, max: 3 }];
const send = (...changes: unknown[]) =>
    parseWorkshopRequest(JSON.stringify({ type: 'send', id: 1, note: 'New names', changes }));

const good: Change[] = [
    { type: 'field', about: coat, field: 'name', from: 'Coat', to: 'Cloak' },
    { type: 'field', about: coat, field: 'stats.armor', from: null, to: 3 },
    { type: 'field', about: sturdy, field: 'tiers', from: tiers, to: [] },
    { type: 'field', about: coat, field: 'dropLevels', from: { from: 1, to: 5 }, to: { from: 6 } },
    { type: 'field', about: coat, field: 'weapon.tags', from: null, to: ['light'] },
    {
        ...{ type: 'field', about: sturdy, field: 'onWeapons' },
        ...{ from: { with: 'light' }, to: { without: 'light' } },
    },
    { type: 'field', about: sturdy, field: 'rollsOn', from: ['head'], to: ['head', 'chest'] },
    { type: 'text', about: sturdy, from: 'Blocks 3', to: '', value: 3, level: 1 },
    { type: 'add', about: coat, like: 'vest', fields: { name: 'Coat' }, does: 'Warms' },
    { type: 'add', about: sturdy, text: 'Blocks {value}', fields: { tiers }, does: '' },
    { type: 'remove', about: sturdy },
    { type: 'note', about: coat, note: 'Too long' },
    { type: 'note', about: { type: 'place', id: 'head' }, note: 'Needs more' },
    { type: 'picture', about: coat, note: 'In red' },
    {
        ...{ type: 'drawing', about: coat, run: '2026-12-21_18-23-53-plain' },
        ...{ file: 'coat-3.webp', verdict: 'choose', note: '' },
    },
];

const levels = { type: 'field', about: coat, field: 'dropLevels', from: null };
const weapons = { type: 'field', about: sturdy, field: 'onWeapons', from: null };

describe('what the workshop sends', () => {
    it('arrives as it was sent', () => {
        expect(send(...good)).toEqual({ type: 'send', id: 1, note: 'New names', changes: good });
    });

    it('arrives without what doesn’t belong in it', () => {
        const request = send({ type: 'remove', about: { ...coat, more: 1 }, path: '/etc' });
        expect(request).toMatchObject({ changes: [{ type: 'remove', about: coat }] });
        expect(JSON.stringify(request)).not.toMatch(/more|path/);
    });

    it.each([
        ['nothing', undefined],
        ['a kind of change that there isn’t', { type: 'run', about: coat }],
        ['a name that every object has', { type: 'remove', about: { ...coat, id: 'constructor' } }],
        ['a path as a name', { type: 'remove', about: { ...coat, id: '../coat' } }],
        ['a field that can’t be edited', { ...good[0], field: 'react' }],
        ['a stat that every object has', { ...good[1], field: 'stats.__proto__' }],
        ['a field of affixes on an item', { ...good[2], about: coat }],
        ['text for a number', { ...good[1], to: '3' }],
        ['no name', { ...good[0], to: null }],
        ['an endless text', { ...good[0], to: 'x'.repeat(5000) }],
        ['a tier without an end', { ...good[2], to: [{ level: 1, min: 2 }] }],
        ['levels that end before they start', { ...levels, to: { from: 6, to: 5 } }],
        ['levels with something else', { ...levels, to: { from: 6, by: 2 } }],
        ['a tag both needed and ruled out', { ...weapons, to: { with: 'a', without: 'b' } }],
        ['a tag that is no name', { ...weapons, to: { with: 'a b' } }],
        ['a line of an item', { ...good[7], about: coat }],
        ['an added field that isn’t one', { ...good[8], fields: { react: 'x' } }],
        ['an item like nothing', { ...good[8], like: undefined }],
        ['a picture of an affix', { ...good[13], about: sturdy }],
        ['a drawing from elsewhere', { ...good[14], file: '../../world.json' }],
        ['a verdict that there isn’t', { ...good[14], verdict: 'burn' }],
    ])('is refused as a whole with %s in it', (_, change) => {
        expect(send(good[0], change)).toBeUndefined();
    });

    it('is refused when it is nothing at all', () => {
        expect(send()).toBeUndefined();
        for (const text of ['', 'null', '[]', '{"type":"send","id":1}', '{"type":"other","id":1}'])
            expect(parseWorkshopRequest(text)).toBeUndefined();
        expect(parseWorkshopRequest(new Uint8Array(3))).toBeUndefined();
    });

    it('asks for drawings only by names', () => {
        const ask = (request: object) =>
            parseWorkshopRequest(JSON.stringify({ id: 1, ...request }));
        const drawing = { type: 'getDrawing', run: 'a-run', file: 'coat-3.webp' };
        expect(ask(drawing)).toEqual({ id: 1, ...drawing });
        expect(ask({ ...drawing, run: '..' })).toBeUndefined();
        expect(ask({ ...drawing, file: 'a/b.webp' })).toBeUndefined();
        expect(ask({ type: 'listDrawings', item: 'coat' })).toBeDefined();
        expect(ask({ type: 'listDrawings', item: '..' })).toBeUndefined();
    });
});
