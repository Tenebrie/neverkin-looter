import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { findRunningGames } from './runningGames.ts';

const NOW = Date.parse('2026-01-01T12:00:00Z');
const at = (secondsAgo: number) => new Date(NOW - secondsAgo * 1000).toISOString();

let folder: string;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'stats-'))));
afterEach(() => rmSync(folder, { recursive: true }));

function write(name: string, ...entries: object[]): string {
    const file = join(folder, name);
    writeFileSync(file, entries.map((entry) => `${JSON.stringify(entry)}\n`).join(''));
    return file;
}

it('notices games by what a client or a server with a player has just written', () => {
    const dev = write('dev', { at: at(3), player: 1, client: { frameMs: {} } });
    // As `npm run play` writes, whose clients report nothing.
    const play = write('play', { at: at(3), server: { ticksDue: {}, 'backlog.7': {} } });
    const empty = write('empty', { at: at(3), server: { ticksDue: {} } });
    const old = write('old', { at: at(60), server: { 'backlog.7': {} } });
    const later = write('later', { at: at(60), player: 1, client: {} }, { at: at(2), report: 'x' });
    const files = [dev, play, empty, old, later];
    expect(findRunningGames(files, NOW)).toEqual([dev, play]);
});

it('reads only the end of a long file, and skips a line that is still being written', () => {
    const file = write('long', ...Array.from({ length: 2000 }, () => ({ at: at(99), client: {} })));
    writeFileSync(file, `${JSON.stringify({ at: at(1), client: {} })}\n{"at":"20`, { flag: 'a' });
    expect(findRunningGames([file], NOW)).toEqual([file]);
});
