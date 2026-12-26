import { keepInFolder } from './reportLog.ts';

export interface ChangeLog<Change> {
    /** Returns the name of the folder, or undefined if they couldn't be kept. */
    save(note: string, changes: readonly Change[]): string | undefined;
}

/**
 * Keeps what a workshop sends, each time in a folder of its own, named as those of reports are:
 * `changes.json` with everything exactly, and `changes.md` to read. `tool` is what sends it, such as `item workshop`, and
 * `write` puts the changes in sections. `getCommit` says what the changes were made to.
 */
export const createChangeLog = <Change>(
    folder: string,
    tool: string,
    write: (changes: readonly Change[]) => string,
    getCommit: () => string | undefined = () => undefined,
    now = () => new Date(),
): ChangeLog<Change> => ({
    save(note, changes) {
        try {
            const commit = getCommit();
            const about = { note, commit, at: now().toISOString(), changes };
            const count = `${changes.length} change${changes.length === 1 ? '' : 's'}`;
            const base = commit === undefined ? '' : `, made on commit ${commit}`;
            const said = note ? `${note}\n\n` : '';
            return keepInFolder(folder, now(), note, {
                'changes.json': `${JSON.stringify(about, null, 4)}\n`,
                'changes.md': `# From the ${tool}\n\n${count}${base}.\n\n${said}${write(changes)}`,
            });
        } catch (error) {
            console.warn(`Could not save what the ${tool} sent:`, (error as Error).message);
            return undefined;
        }
    },
});
