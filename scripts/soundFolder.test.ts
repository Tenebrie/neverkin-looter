import { execFileSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { writeWav } from './soundFile.ts';
import { listSounds, prepareSounds } from './soundFolder.ts';

let root: string;
let raw: string;
let ready: string;

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'sounds-'));
    raw = join(root, 'raw');
    ready = join(root, 'public/sounds');
    mkdirSync(raw);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const addRaw = (name: string, { pitch = 440, volume = 0.5 } = {}) => {
    const samples = Float32Array.from(
        { length: 4800 },
        (_, index) => volume * Math.sin((2 * Math.PI * pitch * index) / 48_000),
    );
    // What is too loud for the file is cut off.
    const file = writeWav({ rate: 48_000, channels: [samples] });
    writeFileSync(join(raw, `${name}.wav`), file);
    return file;
};

it('makes only what is new or has changed, and removes what is gone', () => {
    const first = addRaw('hit-one');
    addRaw('hit-two');
    expect(prepareSounds(raw, ready)).toMatchObject({ made: ['hit-one', 'hit-two'], kept: [] });
    expect(listSounds(ready)).toEqual(['hit-one', 'hit-two']);
    expect(prepareSounds(raw, ready)).toMatchObject({ made: [], kept: ['hit-one', 'hit-two'] });

    addRaw('hit-two', { pitch: 880 });
    addRaw('step-three');
    expect(prepareSounds(raw, ready)).toMatchObject({
        made: ['hit-two', 'step-three'],
        kept: ['hit-one'],
    });
    rmSync(join(raw, 'step-three.wav'));
    rmSync(join(ready, 'hit-two.wav'));
    expect(prepareSounds(raw, ready)).toMatchObject({
        made: ['hit-two'],
        removed: ['step-three'],
    });
    expect(readdirSync(ready).sort()).toEqual(['hit-one.wav', 'hit-two.wav', 'prepared.json']);
    expect(readFileSync(join(raw, 'hit-one.wav'))).toEqual(first);
});

it('leaves out clipped and broken files every time, says why, and makes the others', () => {
    addRaw('hit-one');
    addRaw('hit-clipped');
    writeFileSync(join(raw, 'hit-broken.wav'), 'half a download');
    writeFileSync(join(raw, 'notes.txt'), 'not a sound');
    prepareSounds(raw, ready);
    // Also one that was fine before.
    addRaw('hit-clipped', { volume: 2 });
    for (const removed of [['hit-clipped'], []]) {
        const done = prepareSounds(raw, ready);
        expect(done).toMatchObject({ kept: ['hit-one'], removed });
        expect(done.failed).toEqual([
            { name: 'hit-broken', reason: 'It is not a WAV file' },
            { name: 'hit-clipped', reason: 'It is clipped: its peaks are cut off' },
        ]);
        expect(listSounds(ready)).toEqual(['hit-one']);
    }
});

it('mixes what has a recipe, once all of its parts are there, and again when that changes', () => {
    addRaw('deepHit');
    const hit = (loudness: number) => ({
        'hit-mixed': [{ raw: 'deepHit' }, { raw: 'hit-one', loudness }],
    });
    expect(prepareSounds(raw, ready, hit(0)).made).toEqual([]);
    addRaw('hit-one', { pitch: 880 });
    expect(prepareSounds(raw, ready, hit(0)).made).toEqual(['hit-mixed', 'hit-one']);
    expect(prepareSounds(raw, ready, hit(0)).made).toEqual([]);
    expect(prepareSounds(raw, ready, hit(-6)).made).toEqual(['hit-mixed']);
    expect(listSounds(ready)).toEqual(['hit-mixed', 'hit-one']);
});

it('leaves nothing behind without raw files', () => {
    expect(prepareSounds(join(root, 'nowhere'), ready).made).toEqual([]);
    expect(existsSync(ready)).toBe(false);
    expect(listSounds(ready)).toEqual([]);
});

it('keeps bought sounds out of git, as their licence demands', () => {
    const cwd = resolve(import.meta.dirname, '..');
    const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' });
    const files = ['sounds/raw/hit-a.wav', 'public/sounds/hit-a.wav', 'dist/sounds/hit-a.wav'];
    expect(
        git('check-ignore', '--no-index', ...files)
            .trim()
            .split('\n'),
    ).toEqual(files);
    // Whatever their folder.
    expect(git('ls-files', '*.wav')).toBe('');
});
