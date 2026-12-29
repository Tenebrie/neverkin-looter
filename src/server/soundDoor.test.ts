import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Message } from '../net/connection.ts';
import type { SoundChange } from '../net/soundChanges.ts';
import { createSoundChangeLog } from './soundChangeLog.ts';
import { createSoundDoor } from './soundDoor.ts';
import { createSoundVoteLog } from './soundVoteLog.ts';
import { createSpareVerdictLog } from './spareVerdictLog.ts';

const AT = new Date(2026, 11, 24, 9, 5, 7);
let folder: string;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'entailorment-sounds-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** What the server says to one request, or whether it closed the connection. */
function ask(request: unknown): unknown {
    const now = () => AT;
    let said: unknown;
    let hear: (data: Message) => void = () => {};
    createSoundDoor(
        createSoundChangeLog(join(folder, 'sounds'), () => 'abc1234', now),
        createSoundVoteLog(join(folder, 'votes.jsonl'), now),
        createSpareVerdictLog(join(folder, 'spares.jsonl'), now),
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

const quieter: SoundChange = {
    ...{ type: 'setting', cue: 'hoofSlam', setting: 'loudness', from: 2, to: -1.5 },
};
const moved: SoundChange = {
    ...{ type: 'cues', sound: 'punch-boxingGlove', from: ['hoofHit'], to: ['bluntHit', 'hoofHit'] },
};
const wider: SoundChange = { ...quieter, setting: 'pitch', from: 1, to: 2 };

it('keeps what is sent, exactly and to read', () => {
    const name = '2026-12-24_09-05-07-heavier-hooves';
    const changes = [quieter, moved, wider];
    expect(ask({ type: 'send', id: 8, note: 'Heavier hooves', changes })).toEqual({ id: 8, name });
    const read = (file: string) => readFileSync(join(folder, 'sounds', name, file), 'utf8');
    expect(JSON.parse(read('changes.json'))).toEqual({
        ...{ note: 'Heavier hooves', commit: 'abc1234', at: AT.toISOString() },
        changes,
    });
    expect(read('changes.md')).toBe(`# From the sound library

3 changes, made on commit abc1234.

Heavier hooves

## \`hoofSlam\`

- **Loudness:** 2 dB → −1.5 dB
- **Pitch:** ±1 semitones → ±2 semitones

## \`punch-boxingGlove\`

- **Used for:** hoofHit → bluntHit, hoofHit
`);
});

it('keeps what is said about the pile, to read as well', () => {
    const about = { type: 'pile', cue: 'hoofSlam' } as const;
    const changes: SoundChange[] = [
        { ...about, sound: 'slam-warm', decision: 'keep', comment: 'Warm, for a door? ' },
        { ...about, sound: 'slam-thin', decision: 'reject', comment: '' },
        { ...about, sound: 'slam-odd', decision: 'open', comment: 'Too long' },
    ];
    const { name } = ask({ type: 'send', id: 3, note: '', changes }) as { name: string };
    const read = (file: string) => readFileSync(join(folder, 'sounds', name, file), 'utf8');
    expect(JSON.parse(read('changes.json'))).toMatchObject({ changes });
    expect(read('changes.md')).toContain(`## \`slam-warm\`

- **Spare for hoofSlam:** on the pile → keep, and find it a home: “Warm, for a door?”

## \`slam-thin\`

- **Spare for hoofSlam:** on the pile → reject

## \`slam-odd\`

- **Spare for hoofSlam:** on the pile → not decided: “Too long”
`);
});

it('says so when nothing could be kept', () => {
    writeFileSync(join(folder, 'sounds'), 'a file in the way');
    expect(ask({ type: 'send', id: 1, note: '', changes: [moved] })).toEqual({ id: 1, name: null });
});

it('keeps votes with those from the game', () => {
    const vote = { sound: 'hit-swordCut1', verdict: 'out', comment: 'Too wet' };
    expect(ask({ type: 'vote', id: 2, ...vote })).toEqual({ id: 2, isKept: true });
    const line: unknown = JSON.parse(readFileSync(join(folder, 'votes.jsonl'), 'utf8'));
    expect(line).toEqual({ at: AT.toISOString(), ...vote });
});

it('keeps verdicts on spare sounds line by line, and says so if it can’t', () => {
    const about = { type: 'pile', cue: 'hoofSlam' } as const;
    const verdicts = [
        { ...about, sound: 'slam-warm', decision: 'keep', comment: 'For a door?' },
        { ...about, sound: 'slam-thin', decision: 'reject', comment: '' },
    ];
    expect(ask({ type: 'judge', id: 4, verdicts })).toEqual({ id: 4, isKept: true });
    const lines = readFileSync(join(folder, 'spares.jsonl'), 'utf8').trim().split('\n');
    expect(lines.map((line) => JSON.parse(line) as unknown)).toEqual(
        verdicts.map(({ sound, cue, decision, comment }) => ({
            ...{ at: AT.toISOString(), sound, cue, decision, comment },
        })),
    );
    rmSync(join(folder, 'spares.jsonl'));
    mkdirSync(join(folder, 'spares.jsonl'));
    expect(ask({ type: 'judge', id: 5, verdicts })).toEqual({ id: 5, isKept: false });
    expect(ask({ type: 'judge', id: 6, verdicts: [moved] })).toBe('closed');
});

it('writes nothing for a request that makes no sense', () => {
    const spare = { type: 'pile', sound: 'hit-a', cue: 'hit', decision: 'keep', comment: '' };
    const wrong = [
        { ...quieter, to: 80 },
        { ...quieter, to: null },
        { ...quieter, setting: 'voices' },
        { ...quieter, cue: '__proto__' },
        { ...moved, sound: '../../save' },
        { ...moved, to: ['hoofHit', 'hoofHit'] },
        { ...spare, decision: 'burn' },
        { ...spare, sound: 'pile/hit-a' },
        { ...spare, comment: 'a'.repeat(301) },
        { ...spare, cue: undefined },
        { type: 'run' },
    ];
    for (const change of wrong)
        expect(ask({ type: 'send', id: 1, note: '', changes: [quieter, change] })).toBe('closed');
    expect(ask({ type: 'send', id: 1, note: '', changes: [] })).toBe('closed');
    expect(ask({ type: 'send', note: '', changes: [quieter] })).toBe('closed');
    const vote = { type: 'vote', id: 1, sound: 'hit-a', verdict: 'out', comment: '' };
    expect(ask({ ...vote, verdict: 'maybe' })).toBe('closed');
    expect(ask({ ...vote, comment: 'a'.repeat(301) })).toBe('closed');
    expect(readdirSync(folder)).toEqual([]);
});
