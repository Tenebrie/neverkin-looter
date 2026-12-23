import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Monitor } from './game.ts';

/**
 * Appends what players say about sounds to a file, one JSON object per line. The last line about a
 * sound counts, as votes can be taken back.
 */
export const createSoundVoteLog = (
    path: string,
    now = () => new Date(),
): Required<Pick<Monitor, 'saveSoundVote'>> => ({
    saveSoundVote(vote) {
        try {
            mkdirSync(dirname(path), { recursive: true });
            appendFileSync(path, `${JSON.stringify({ at: now().toISOString(), ...vote })}\n`);
        } catch (error) {
            console.warn('Could not save a vote on a sound:', (error as Error).message);
        }
    },
});
