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
];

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

3 changes, made on commit abc1234.

A better coat

## Coat, item \`coat\`

- **Name:** “Coat” → “Cloak”
- **Note:** Longer,
  and darker

## Lucky, affix \`lucky\`

- **New affix:** Name: “Lucky”
  Rolls on: head (light or sword), hand
  Line: “Finds {value} coins.”
  What it should do: More scrap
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
