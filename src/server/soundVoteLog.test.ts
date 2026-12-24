import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createSoundVoteLog } from './soundVoteLog.ts';

it('keeps every vote on a line of its own, in order', () => {
    const root = mkdtempSync(join(tmpdir(), 'votes-'));
    try {
        const path = join(root, 'logs/soundVotes.jsonl');
        const log = createSoundVoteLog(path, () => new Date(0));
        log.saveSoundVote({ player: 3, sound: 'hit-first', verdict: 'out', comment: 'Too "wet"' });
        log.saveSoundVote({ player: 3, sound: 'hit-first', verdict: 'none', comment: '' });
        const at = '1970-01-01T00:00:00.000Z';
        const lines = readFileSync(path, 'utf8').trim().split('\n');
        expect(lines.map((line) => JSON.parse(line) as unknown)).toEqual([
            { at, player: 3, sound: 'hit-first', verdict: 'out', comment: 'Too "wet"' },
            { at, player: 3, sound: 'hit-first', verdict: 'none', comment: '' },
        ]);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
