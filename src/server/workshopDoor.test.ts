import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { workshopContent } from '../../tests/support/workshopContent.ts';
import type { Message } from '../net/connection.ts';
import type { Change } from '../net/workshopChanges.ts';
import { isOwnPage } from './webSocketServer.ts';
import { createReportLog, loadReportedWorld } from './reportLog.ts';
import { createWorkshopDoor } from './workshopDoor.ts';
import { createWorkshopLog } from './workshopLog.ts';

const AT = new Date(2026, 11, 24, 9, 5, 7);
const RUN = '2026-12-21_18-23-53-plain';

let folder: string;
beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'entailorment-workshop-'));
    const run = join(folder, 'images', RUN);
    mkdirSync(run, { recursive: true });
    const jobs = [
        { kind: 'coat', seed: 3, cutout: 'coat-3.webp' },
        // Came out black, so that there is no cut-out.
        { kind: 'coat', seed: 4, cutout: 'coat-4.webp', black: true },
        { kind: 'hat', seed: 3, cutout: 'hat-3.webp' },
    ];
    writeFileSync(join(run, 'run.json'), JSON.stringify({ style: 'plain', jobs }));
    for (const file of ['coat-3.webp', 'hat-3.webp']) writeFileSync(join(run, file), 'picture');
    writeFileSync(join(folder, 'images', 'sheet.png'), 'picture');
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** What the server says to one request, or whether it closed the connection. */
function ask(request: unknown): unknown {
    const log = createWorkshopLog(
        join(folder, 'workshop'),
        workshopContent,
        () => 'abc1234',
        () => AT,
    );
    let said: unknown;
    let hear: (data: Message) => void = () => {};
    createWorkshopDoor(
        log,
        join(folder, 'images'),
        createReportLog(join(folder, 'reports'), undefined, () => AT, 'abc1234'),
    )({
        send: (data) => {
            said = JSON.parse(data as string);
        },
        close: () => (said = 'closed'),
        onMessage: (handler) => (hear = handler),
        onClose: () => {},
    });
    hear(JSON.stringify(request));
    return said;
}

const changes: Change[] = [
    {
        ...{ type: 'field', about: { type: 'item', id: 'coat' }, field: 'name' },
        ...{ from: 'Coat', to: 'Cloak' },
    },
    { type: 'note', about: { type: 'item', id: 'coat' }, note: 'Longer,\nand darker' },
    {
        ...{ type: 'add', about: { type: 'affix', id: 'lucky' }, text: 'Finds {value} coins.' },
        ...{
            fields: { name: 'Lucky', rollsOn: { head: ['light', 'sword'], hand: 'any' } },
            does: 'More scrap',
        },
    },
    {
        ...{ type: 'add', about: { type: 'affix', id: 'unnamedPrefix' }, like: 'sturdy' },
        text: 'Block {value} damage\nHeal {5 of 20} health in 3 s',
        fields: {
            ...{ name: '', kind: 'prefix', family: '', grows: true },
            tiers: [{ level: 1, min: 10, max: 20 }],
            alters: { tags: ['light'], weakType: 'fire' },
        },
        does: '',
    },
    {
        ...{ type: 'text', about: { type: 'affix', id: 'sturdy' }, value: 20, level: 1 },
        ...{ from: 'Blocks 20 damage every 6 s', text: 'Block {value} damage\nevery 6 s' },
    },
    {
        ...{ type: 'add', about: { type: 'keyword', id: 'slow' }, does: '' },
        fields: { name: 'Slow', description: 'Not fast.', onlyWhereMarked: true },
    },
];

it('keeps what is said about an outfit as a whole with the rest', () => {
    const about = { type: 'outfit', id: 'bakersOutfit' } as const;
    const sent: Change[] = [
        {
            ...{ type: 'implicit', about, on: 'coat', from: null },
            to: { pieces: 4, text: 'Bake bread\nGain +2 armor' },
        },
        { type: 'note', about, note: 'More flour' },
        {
            ...{ type: 'implicit', about: { type: 'outfit', id: 'tailorsOutfit' } },
            ...{ on: 'hat', from: { pieces: 3, text: 'Sew' }, to: null },
        },
        {
            ...{ type: 'implicit', about: { type: 'outfit', id: 'tailorsOutfit' } },
            ...{ on: null, from: null, to: { pieces: 1, text: 'Sew more' } },
        },
    ];
    const name = '2026-12-24_09-05-07-bread';
    expect(ask({ type: 'send', id: 1, note: 'Bread', changes: sent })).toEqual({ id: 1, name });
    const read = (file: string) => readFileSync(join(folder, 'workshop', name, file), 'utf8');
    expect(JSON.parse(read('changes.json'))).toMatchObject({ changes: sent });
    expect(read('changes.md')).toContain(`## outfit \`bakersOutfit\`

- **Implicit of Coat:** none → with 4 pieces: “Bake bread
  Gain +2 armor”
- **Note:** More flour

## outfit \`tailorsOutfit\`

- **Implicit of Hat:** with 3 pieces: “Sew” → none
- **Implicit for a piece still to be chosen:** none → by itself: “Sew more”
`);
});

it('keeps what is sent, exactly and to read', () => {
    const name = '2026-12-24_09-05-07-a-better-coat';
    const request = { type: 'send', id: 8, note: 'A better coat', changes };
    expect(ask(request)).toEqual({ id: 8, name });
    const read = (file: string) => readFileSync(join(folder, 'workshop', name, file), 'utf8');
    expect(JSON.parse(read('changes.json'))).toEqual({
        ...{ note: 'A better coat', commit: 'abc1234', at: AT.toISOString() },
        changes,
    });
    expect(read('changes.md')).toBe(`# From the item workshop

6 changes, made on commit abc1234.

A better coat

## Coat, item \`coat\`

- **Name:** “Coat” → “Cloak”
- **Note:** Longer,
  and darker

## Lucky, affix \`lucky\`

- **New affix:** Name: “Lucky”
  Rolls on: head (light or sword), hand
  Reads, for a value of 0 at level 1: “Finds 0 coins.” (0 is what it rolled)
  What it should do: More scrap

## Unnamed prefix, affix \`unnamedPrefix\`

- **New affix, like sturdy:** Name: none yet, so please find one
  Kind: “prefix”
  Family: one of its own
  Grows with level: yes
  Tiers: from level 1: 10–20
  Alters its item: it becomes light, its weak alignment becomes fire
  Reads, for a value of 20 at level 1: “Block 20 damage
  Heal 5 health in 3 s” (20 is what it rolled; 5 rolls along, as that share of 20; 3 is fixed)

## Sturdy, affix \`sturdy\`

- **Line, for a value of 20 at level 1:** “Blocks 20 damage every 6 s” → “Block 20 damage
  every 6 s” (20 is what it rolled; 6 is fixed)

## Slow, keyword \`slow\`

- **New keyword:** Name: “Slow”
  Meaning: “Not fast.”
  Only marked: yes
`);
    // Twice in a second, neither is lost.
    expect(ask(request)).toEqual({ id: 8, name: `${name}-2` });
});

it('says so when nothing could be kept', () => {
    writeFileSync(join(folder, 'workshop'), 'a file in the way');
    expect(ask({ type: 'send', id: 1, note: '', changes })).toEqual({ id: 1, name: null });
});

it('keeps a problem with the workshop among the reports, with the draft and without a world', () => {
    const client = {
        ...{ url: 'http://localhost:3000/workshop#/affixes/lucky', window: '1728x909' },
        ...{ pixelRatio: 2, browser: 'A browser', errors: [] },
    };
    const draft = [{ change: changes[0], sentIn: 'a-folder' }, { change: changes[2] }];
    const image = `data:image/jpeg;base64,${Buffer.from('picture').toString('base64')}`;
    const report = { type: 'report', id: 3, note: 'Tags overlap', image, client, draft };
    const name = '2026-12-24_09-05-07-tags-overlap';
    expect(ask(report)).toEqual({ id: 3, name });
    const saved = join(folder, 'reports', name);
    expect(readdirSync(saved).sort()).toEqual(['report.json', 'screenshot.jpg']);
    expect(readFileSync(join(saved, 'screenshot.jpg'), 'utf8')).toBe('picture');
    expect(JSON.parse(readFileSync(join(saved, 'report.json'), 'utf8'))).toEqual({
        ...{ from: 'workshop', note: 'Tags overlap', commit: 'abc1234', client, draft },
    });
    expect(() => loadReportedWorld(saved)).toThrow('has no world to load');
});

it('writes nothing for a request that makes no sense', () => {
    expect(ask({ type: 'send', id: 1, note: '', changes: [{ type: 'run' }] })).toBe('closed');
    expect(readdirSync(folder)).toEqual(['images']);
});

it('shows what was drawn of an item', () => {
    const drawing = { run: RUN, file: 'coat-3.webp', style: 'plain', seed: 3 };
    expect(ask({ type: 'listDrawings', id: 2, item: 'coat' })).toEqual({
        id: 2,
        drawings: [drawing],
    });
    const { run, file } = drawing;
    const image = `data:image/webp;base64,${Buffer.from('picture').toString('base64')}`;
    expect(ask({ type: 'getDrawing', id: 3, run, file })).toEqual({ id: 3, image });
    expect(ask({ type: 'getDrawing', id: 3, run, file: 'run.json' })).toEqual({
        id: 3,
        image: null,
    });
});

it('is only open to our own pages', () => {
    const host = 'localhost:7777';
    expect(isOwnPage({ host })).toBe(true);
    expect(isOwnPage({ host, origin: 'http://localhost:3000' })).toBe(true);
    expect(isOwnPage({ host, origin: 'http://127.0.0.1:3000' })).toBe(true);
    expect(isOwnPage({ host: '192.0.2.7:7777', origin: 'http://192.0.2.7:3000' })).toBe(true);
    expect(isOwnPage({ host, origin: 'https://example.com' })).toBe(false);
    expect(isOwnPage({ host, origin: 'null' })).toBe(false);
});
