import { describe, expect, it } from 'vitest';
import type { Change } from '../../src/net/workshopChanges.ts';
import { parseWorkshopRequest } from '../../src/net/workshopChanges.ts';

const coat = { type: 'item', id: 'coat' } as const;
const sturdy = { type: 'affix', id: 'sturdy' } as const;
const light = { type: 'tag', id: 'light' } as const;
const slow = { type: 'keyword', id: 'slow' } as const;
const tiers = [{ level: 1, min: 2, max: 3 }];
const send = (...changes: unknown[]) =>
    parseWorkshopRequest(JSON.stringify({ type: 'send', id: 1, note: 'New names', changes }));

const good: Change[] = [
    { type: 'field', about: coat, field: 'name', from: 'Coat', to: 'Cloak' },
    { type: 'field', about: coat, field: 'stats.armor', from: null, to: 3 },
    { type: 'field', about: sturdy, field: 'tiers', from: tiers, to: [] },
    { type: 'field', about: coat, field: 'dropLevels', from: { from: 1, to: 5 }, to: { from: 6 } },
    { type: 'field', about: coat, field: 'tags', from: null, to: ['light'] },
    {
        ...{ type: 'field', about: sturdy, field: 'rollsOn' },
        ...{ from: { head: 'any' }, to: { head: 'any', hand: ['sword', 'light'] } },
    },
    { type: 'field', about: light, field: 'description', from: 'Light.', to: 'Weighs little.' },
    { type: 'text', about: sturdy, from: 'Blocks 3', text: '', value: 3, level: 1 },
    { type: 'add', about: coat, like: 'vest', fields: { name: 'Coat' }, does: 'Warms' },
    { type: 'add', about: sturdy, text: 'Blocks {value}', fields: { tiers }, does: '' },
    { type: 'add', about: sturdy, like: 'nimble', text: 'a\nb', fields: { name: '' }, does: '' },
    { type: 'add', about: light, fields: { name: 'light', description: '' }, does: '' },
    { type: 'field', about: sturdy, field: 'shelved', from: null, to: true },
    {
        ...{ type: 'field', about: sturdy, field: 'alters', from: { weakType: 'fire' } },
        to: { tags: ['light'], weakType: 'cold' },
    },
    { type: 'field', about: slow, field: 'onlyWhereMarked', from: null, to: true },
    { type: 'add', about: slow, fields: { name: 'Slow', description: 'Not fast.' }, does: '' },
    { type: 'remove', about: sturdy },
    { type: 'remove', about: light },
    { type: 'note', about: coat, note: 'Too long' },
    { type: 'note', about: { type: 'place', id: 'head' }, note: 'Needs more' },
    { type: 'picture', about: coat, note: 'In red' },
    {
        ...{ type: 'drawing', about: coat, run: '2026-12-21_18-23-53-plain' },
        ...{ file: 'coat-3.webp', verdict: 'choose', note: '' },
    },
];

/** The first of these that is of a type. */
const find = (type: Change['type']) => good.find((change) => change.type === type);
const levels = { type: 'field', about: coat, field: 'dropLevels', from: null };
const alters = { type: 'field', about: sturdy, field: 'alters', from: null };
const rolls = { type: 'field', about: sturdy, field: 'rollsOn', from: {} };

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
        ['a tag that is no name', { ...rolls, to: { hand: ['a b'] } }],
        ['a list of no tags', { ...rolls, to: { hand: [] } }],
        ['a rule that there isn’t', { ...rolls, to: { hand: 'all' } }],
        ['a list of slots', { ...rolls, to: ['hand'] }],
        ['a slot that every object has', { ...rolls, to: { constructor: 'any' } }],
        ['a tag without a meaning', { ...rolls, about: light, field: 'description', to: null }],
        ['tags on a tag', { ...rolls, about: light, field: 'tags', to: ['a'] }],
        ['an affix that alters nothing', { ...alters, to: {} }],
        ['an affix that gives no tags', { ...alters, to: { tags: [] } }],
        ['a type that there isn’t', { ...alters, to: { weakType: 'gossip' } }],
        ['something else that is altered', { ...alters, to: { weakType: 'fire', stats: {} } }],
        ['a rewording in the old form', { ...find('text'), text: undefined, to: '' }],
        ['a line of a keyword', { ...find('text'), about: slow }],
        ['a picture of a tag', { type: 'picture', about: light, note: '' }],
        ['a line of an item', { ...find('text'), about: coat }],
        ['an added field that isn’t one', { ...find('add'), fields: { react: 'x' } }],
        ['an item like nothing', { ...find('add'), like: undefined }],
        ['a picture of an affix', { ...find('picture'), about: sturdy }],
        ['a drawing from elsewhere', { ...find('drawing'), file: '../../world.json' }],
        ['a verdict that there isn’t', { ...find('drawing'), verdict: 'burn' }],
    ])('is refused as a whole with %s in it', (_, change) => {
        expect(send(good[0], change)).toBeUndefined();
    });

    it('is refused when it is nothing at all', () => {
        expect(send()).toBeUndefined();
        for (const text of ['', 'null', '[]', '{"type":"send","id":1}', '{"type":"other","id":1}'])
            expect(parseWorkshopRequest(text)).toBeUndefined();
        expect(parseWorkshopRequest(new Uint8Array(3))).toBeUndefined();
    });

    it('reports a problem with the page and the draft, or not at all', () => {
        const error = { at: '2026-12-24T09:05:07Z', message: 'Oh no', times: 2, stack: 'at x' };
        const client = {
            ...{ url: 'http://localhost/workshop#/tags', window: '800x600', pixelRatio: 1 },
            ...{ browser: 'A browser', errors: [error] },
        };
        const draft = [{ change: good[0], sentIn: 'a-folder' }, { change: good[1] }];
        const image = 'data:image/jpeg;base64,AAAA';
        const report = { type: 'report', id: 1, note: 'It broke', image, client, draft };
        const parse = (request: object) => parseWorkshopRequest(JSON.stringify(request));
        expect(parse(report)).toEqual(report);
        const why = { ...client, captureError: 'Too large' };
        const blind = { type: 'report', id: 1, note: 'It broke', client: why, draft };
        expect(parse(blind)).toEqual(blind);
        const messy = { ...report, world: {}, client: { ...client, cookies: 'x' } };
        expect(parse(messy)).toEqual(report);
        for (const wrong of [
            { note: undefined },
            { image: 'data:image/png;base64,AAAA' },
            { client: undefined },
            { client: { ...client, url: 3 } },
            { client: { ...client, errors: [{ ...error, stack: 'x'.repeat(5000) }] } },
            { draft: undefined },
            { draft: [{ change: { type: 'run' } }] },
            { draft: [{ change: good[0], sentIn: 3 }] },
        ])
            expect(
                parse({ ...report, ...wrong }),
                JSON.stringify(wrong).slice(0, 80),
            ).toBeUndefined();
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
