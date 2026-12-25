import { createHash } from 'node:crypto';
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    renameSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { isSudden } from '../src/client/sound/cues.ts';
import { getMainCheckout } from './mainCheckout.ts';
import { changeLoudness, makeGameReady, makeLoop, readWav, writeWav } from './soundFile.ts';
import type { SoundPart } from './soundRecipes.ts';
import { getLoudness, mixParts, RECIPES } from './soundRecipes.ts';

// The bought sounds, whose licence forbids passing them on, so git ignores both folders: the raw files
// in the main checkout, and what the game plays in each worktree.

/** Such as `hit-swordCut1.wav`, see `CueDef.candidates` in `src/client/sound/cues.ts`. */
const FILE = /^([a-z][a-zA-Z]*-[a-zA-Z0-9]+)\.wav$/;
/** What a place sounds like, see `ambienceLayers.ts`. */
const isLoop = (name: string) => name.startsWith('ambience-');
/** What each file was made from, so that only changes are made again. */
const STAMPS = 'prepared.json';

/** Where this worktree keeps the sounds that its client loads. */
export const GAME_SOUNDS = resolve(import.meta.dirname, '../public/sounds');

/** The names of the sounds in a folder. None if there is no such folder. */
export function listSounds(folder = GAME_SOUNDS): string[] {
    if (!existsSync(folder)) return [];
    return readdirSync(folder)
        .flatMap((file) => FILE.exec(file)?.[1] ?? [])
        .sort();
}

/** What goes into a file besides the raw one: the code that makes it. */
const readCode = () =>
    ['soundFile.ts', 'soundRecipes.ts'].map((file) =>
        readFileSync(join(import.meta.dirname, file)),
    );

function readStamps(folder: string): Record<string, string> {
    try {
        return JSON.parse(readFileSync(join(folder, STAMPS), 'utf8')) as Record<string, string>;
    } catch {
        return {};
    }
}

/** Never half written, as another game of the same worktree may read it. */
function replaceFile(path: string, data: string | Buffer): void {
    const draft = `${path}.${process.pid}.tmp`;
    writeFileSync(draft, data);
    renameSync(draft, path);
}

export interface Preparation {
    made: string[];
    kept: string[];
    removed: string[];
    /** Files that can't be used, such as clipped ones, with the reason. The others are ready. */
    failed: { name: string; reason: string }[];
}

/** Brings `folder` up to date with the raw files, which stay as they are. */
export function prepareSounds(
    raw: string,
    folder: string,
    recipes: Readonly<Record<string, readonly SoundPart[]>> = RECIPES,
): Preparation {
    const getPath = (name: string) => join(raw, `${name}.wav`);
    // Without all of its parts, a sound can't be made.
    const mixed = Object.keys(recipes).filter((name) =>
        recipes[name]?.every((part) => existsSync(getPath(part.raw))),
    );
    const names = [...new Set([...listSounds(raw), ...mixed])].sort();
    const before = listSounds(folder);
    const done: Preparation = { made: [], kept: [], removed: [], failed: [] };
    if (names.length === 0 && before.length === 0) return done;
    mkdirSync(folder, { recursive: true });
    const old = readStamps(folder);
    const stamps: Record<string, string> = {};
    const code = readCode();
    for (const name of names) {
        const parts = recipes[name];
        const files = new Map(
            (parts?.map((part) => part.raw) ?? [name]).map((file) => [
                file,
                readFileSync(getPath(file)),
            ]),
        );
        const sudden = isSudden(name);
        const hash = createHash('sha256').update(`${sudden} ${JSON.stringify(parts)}`);
        for (const bytes of [...code, ...files.values()]) hash.update(bytes);
        const stamp = hash.digest('hex');
        if (old[name] === stamp && before.includes(name)) {
            stamps[name] = stamp;
            done.kept.push(name);
            continue;
        }
        try {
            const read = (file: string) => readWav(files.get(file) ?? Buffer.alloc(0));
            const sound = parts ? mixParts(parts, read) : read(name);
            const ready = isLoop(name) ? makeLoop(sound) : makeGameReady(sound, sudden);
            const final = parts ? changeLoudness(ready, getLoudness(parts)) : ready;
            replaceFile(join(folder, `${name}.wav`), writeWav(final));
            stamps[name] = stamp;
            done.made.push(name);
        } catch (error) {
            done.failed.push({ name, reason: (error as Error).message });
        }
    }
    for (const name of before) {
        if (name in stamps) continue;
        rmSync(join(folder, `${name}.wav`));
        done.removed.push(name);
    }
    replaceFile(join(folder, STAMPS), JSON.stringify(stamps, null, 2));
    return done;
}

/**
 * Prepares the sounds of this worktree, and says what it did if that was anything. A game without
 * sounds is better than none, so it never throws.
 */
export function prepareGameSounds(): void {
    try {
        const raw = join(getMainCheckout(), 'sounds/raw');
        const { made, removed, failed } = prepareSounds(raw, GAME_SOUNDS);
        if (made.length > 0) console.log(`Prepared ${made.length} sounds`);
        if (removed.length > 0) console.log(`Removed ${removed.length} sounds`);
        for (const { name, reason } of failed) console.warn(`No sound from ${name}: ${reason}`);
    } catch (error) {
        console.warn('The game stays silent:', (error as Error).message);
    }
}
