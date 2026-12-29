import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { SpareVerdict } from '../net/soundChanges.ts';

export interface SpareVerdictLog {
    /** Says whether they could be kept. */
    save(verdicts: readonly SpareVerdict[]): boolean;
}

/** Appends what the user says about spare sounds to a file, one JSON object per line. The last line about a sound counts. */
export const createSpareVerdictLog = (path: string, now = () => new Date()): SpareVerdictLog => ({
    save(verdicts) {
        const at = now().toISOString();
        const lines = verdicts.map(({ sound, cue, decision, comment }) =>
            JSON.stringify({ at, sound, cue, decision, comment }),
        );
        try {
            mkdirSync(dirname(path), { recursive: true });
            appendFileSync(path, `${lines.join('\n')}\n`);
            return true;
        } catch (error) {
            console.warn('Could not save verdicts on sounds:', (error as Error).message);
            return false;
        }
    },
});
