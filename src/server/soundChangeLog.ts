import type { SoundChange } from '../net/soundChanges.ts';
import { describeSoundChange } from '../net/soundChanges.ts';
import type { ChangeLog } from './changeLog.ts';
import { createChangeLog } from './changeLog.ts';

export type SoundChangeLog = ChangeLog<SoundChange>;

/** Keeps what the sound library sends, see `createChangeLog`. */
export const createSoundChangeLog = (
    folder: string,
    getCommit?: () => string | undefined,
    now?: () => Date,
): SoundChangeLog => createChangeLog(folder, 'sound library', writeChanges, getCommit, now);

/** A heading for every cue and sound that is changed, with the old and the new value of each change. */
function writeChanges(changes: readonly SoundChange[]): string {
    const byAbout = Map.groupBy(changes.map(describeSoundChange), ({ about }) => about);
    const sections = [...byAbout].map(([about, some]) => {
        const lines = some.map(
            ({ title, before, after }) => `- **${title}:** ${before} → ${after}`,
        );
        return `## \`${about}\`\n\n${lines.join('\n')}\n`;
    });
    return sections.join('\n');
}
