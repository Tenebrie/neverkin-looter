import type { SoundChange } from '../net/soundChanges.ts';
import { describeSoundChange } from '../net/soundChanges.ts';
import { keepInFolder } from './reportLog.ts';

export interface SoundChangeLog {
    /** Returns the name of the folder, or undefined if they couldn't be kept. */
    save(note: string, changes: readonly SoundChange[]): string | undefined;
}

/**
 * Keeps what the sound library sends, each time in a folder of its own, named as those of reports are:
 * `changes.json` with everything exactly, and `changes.md` to read. `getCommit` says what the changes
 * were made to.
 */
export const createSoundChangeLog = (
    folder: string,
    getCommit: () => string | undefined = () => undefined,
    now = () => new Date(),
): SoundChangeLog => ({
    save(note, changes) {
        try {
            const commit = getCommit();
            const about = { note, commit, at: now().toISOString(), changes };
            return keepInFolder(folder, now(), note, {
                'changes.json': `${JSON.stringify(about, null, 4)}\n`,
                'changes.md': writeChanges(note, commit, changes),
            });
        } catch (error) {
            console.warn('Could not save what the sound library sent:', (error as Error).message);
            return undefined;
        }
    },
});

/** A heading for every cue and sound that is changed, with the old and the new value of each change. */
function writeChanges(
    note: string,
    commit: string | undefined,
    changes: readonly SoundChange[],
): string {
    const byAbout = Map.groupBy(changes.map(describeSoundChange), ({ about }) => about);
    const sections = [...byAbout].map(([about, some]) => {
        const lines = some.map(
            ({ title, before, after }) => `- **${title}:** ${before} → ${after}`,
        );
        return `## \`${about}\`\n\n${lines.join('\n')}\n`;
    });
    const count = `${changes.length} change${changes.length === 1 ? '' : 's'}`;
    const base = commit === undefined ? '' : `, made on commit ${commit}`;
    return `# From the sound library\n\n${count}${base}.\n\n${note ? `${note}\n\n` : ''}${sections.join('\n')}`;
}
