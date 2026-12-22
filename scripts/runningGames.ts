import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, fstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

// Finds out whether someone is playing, from what the servers write to `logs/stats.jsonl`.

/** Servers write every 5 seconds. */
const RECENT_MS = 12_000;
/** Enough for the last few entries of several servers, as logs grow to many megabytes. */
const TAIL_BYTES = 64 * 1024;

/** The stats of every worktree of this repository. Several may share one file, which counts once. */
export function findStatsFiles(root: string): string[] {
    const listed = execFileSync('git', ['worktree', 'list', '--porcelain'], {
        cwd: root,
        encoding: 'utf8',
    });
    const folders = [...listed.matchAll(/^worktree (.*)$/gm)].map(([, folder = '']) => folder);
    const files = folders
        .map((folder) => join(folder, 'logs/stats.jsonl'))
        .filter((file) => existsSync(file));
    return [...new Set(files.map((file) => realpathSync(file)))];
}

function readTail(file: string): string[] {
    const handle = openSync(file, 'r');
    try {
        const { size } = fstatSync(handle);
        const from = Math.max(0, size - TAIL_BYTES);
        const bytes = Buffer.alloc(size - from);
        readSync(handle, bytes, 0, bytes.length, from);
        const lines = bytes.toString('utf8').split('\n');
        // The first is cut off, unless it is the start of the file.
        return from > 0 ? lines.slice(1) : lines;
    } finally {
        closeSync(handle);
    }
}

/**
 * Whether an entry says that someone plays. Clients only report in development, but every server says
 * how many inputs wait for each player, as long as the game isn't paused.
 */
const isPlaying = (entry: { client?: unknown; server?: object }): boolean =>
    entry.client !== undefined ||
    Object.keys(entry.server ?? {}).some((name) => name.startsWith('backlog.'));

/** The files in which a game that isn't paused has just written. */
export function findRunningGames(files: readonly string[], now = Date.now()): string[] {
    return files.filter((file) =>
        readTail(file).some((line) => {
            if (line === '') return false;
            try {
                const entry = JSON.parse(line) as { at: string; server?: object };
                return now - Date.parse(entry.at) < RECENT_MS && isPlaying(entry);
            } catch {
                // Still being written.
                return false;
            }
        }),
    );
}
