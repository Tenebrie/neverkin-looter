import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Message } from '../net/connection.ts';
import type { RoomChange } from '../net/roomChanges.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import { createReportLog } from './reportLog.ts';
import { createRoomChangeLog } from './roomChangeLog.ts';
import { createRoomDoor } from './roomDoor.ts';

const AT = new Date(2026, 11, 26, 9, 5, 7);
let folder: string;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'entailorment-rooms-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** What the server says to one request, or whether it closed the connection. */
function ask(request: unknown): unknown {
    let said: unknown;
    let hear: (data: Message) => void = () => {};
    createRoomDoor(
        createRoomChangeLog(
            join(folder, 'rooms'),
            () => 'abc1234',
            () => AT,
        ),
        createReportLog(join(folder, 'reports')),
        'abc1234',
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

const before: RoomPlan = { turns: 'any', plan: ['#++#', '#..#', '####'] };
const boat = { prop: 'boat', fills: 'block' } as const;
const redrawn: RoomChange = {
    ...{ type: 'room', room: 'dryDock', from: before },
    to: { turns: 'fixed', plan: ['#++#', '#..#', '#BB#', '#BB#', '####'], pieces: { B: boat } },
};
const lone: RoomChange = {
    ...{ type: 'room', room: 'loneRoom', from: null },
    to: { turns: 'any', plan: ['###', '#.#', '###'] },
};
const out: RoomChange = { type: 'weight', place: 'harbour', room: 'dryDock', from: 1, to: null };

it('says what is played, for the page to know whether its draft is from there', () => {
    expect(ask({ type: 'hello', id: 1 })).toEqual({ id: 1, game: 'abc1234' });
});

it('keeps what is sent, exactly and to read', () => {
    const name = '2026-12-26_09-05-07-a-longer-dock';
    const changes = [redrawn, lone, out];
    expect(ask({ type: 'send', id: 8, note: 'A longer dock', changes })).toEqual({ id: 8, name });
    const read = (file: string) => readFileSync(join(folder, 'rooms', name, file), 'utf8');
    expect(JSON.parse(read('changes.json'))).toEqual({
        ...{ note: 'A longer dock', commit: 'abc1234', at: AT.toISOString() },
        changes,
    });
    const text = read('changes.md');
    expect(text).toContain('3 changes, made on commit abc1234.\n\nA longer dock\n');
    expect(text).toContain('## Dry dock, `dryDock`\n\n- Drawn anew, now may not be turned\n');
    expect(text).toContain('- `harbour`: Taken out of the place\n');
    expect(text).toContain(
        '```\n#++#\n#..#\n#BB#\n#BB#\n####\n```\n\n- B: `boat`, one for each block',
    );
    // It can be sent before it is right, and then says so.
    expect(text).toContain('- **Not right yet,** row');
});

it('takes nothing that isn’t a room', () => {
    const send = (changes: unknown) => ask({ type: 'send', id: 1, note: '', changes });
    expect(send([])).toBe('closed');
    expect(send([redrawn, { ...lone, room: '../../main' }])).toBe('closed');
    expect(send([{ ...lone, room: 'class' }])).toBe('closed');
    expect(send([{ ...lone, to: { turns: 'any', plan: ['`${1}`', 7] } }])).toBe('closed');
    expect(send([{ ...lone, to: { turns: 'any', plan: ['x'.repeat(99)] } }])).toBe('closed');
    expect(send([{ ...out, to: -1 }])).toBe('closed');
});
