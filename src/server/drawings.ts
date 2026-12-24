import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Drawing } from '../net/workshopChanges.ts';
import { isFileName } from '../net/workshopChanges.ts';

// What `npm run images` has drawn, see `scripts/itemImages.mjs`: a folder for each run, with cut-outs
// and a `run.json` that says what each shows.

interface Run {
    style?: unknown;
    jobs?: unknown;
}

function readRun(folder: string, run: string): Run {
    try {
        return JSON.parse(readFileSync(join(folder, run, 'run.json'), 'utf8')) as Run;
    } catch {
        // Not a run, or one that is being written.
        return {};
    }
}

/** Every drawing of an item that came out, the latest first. */
export function listDrawings(folder: string, item: string): Drawing[] {
    if (!existsSync(folder)) return [];
    const runs = readdirSync(folder).filter(isFileName).sort().reverse();
    return runs.flatMap((run) => {
        const { style, jobs } = readRun(folder, run);
        if (typeof style !== 'string' || !Array.isArray(jobs)) return [];
        return (jobs as { kind?: unknown; seed?: unknown; cutout?: unknown }[]).flatMap(
            ({ kind, seed, cutout }): Drawing[] =>
                kind === item &&
                typeof seed === 'number' &&
                isFileName(cutout) &&
                existsSync(join(folder, run, cutout))
                    ? [{ run, file: cutout, style, seed }]
                    : [],
        );
    });
}

/** A cut-out as a data URL, or nothing if there is none. */
export function readDrawing(folder: string, run: string, file: string): string | undefined {
    const path = join(folder, run, file);
    if (!isFileName(run) || !isFileName(file) || !file.endsWith('.webp') || !existsSync(path))
        return undefined;
    return `data:image/webp;base64,${readFileSync(path).toString('base64')}`;
}
