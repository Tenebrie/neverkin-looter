import type { ChangeText, Names } from '../net/workshopChangeText.ts';
import { describeChange, getAffixName } from '../net/workshopChangeText.ts';
import type { Change, NoteSubject } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import { keepInFolder } from './reportLog.ts';

export interface WorkshopLog {
    /** Returns the name of the folder, or undefined if they couldn't be kept. */
    save(note: string, changes: readonly Change[]): string | undefined;
}

/**
 * Keeps what the item workshop sends, each time in a folder of its own, named as those of reports are:
 * `changes.json` with everything exactly, and `changes.md` to read. `getCommit` says what the changes
 * were made to.
 */
export const createWorkshopLog = (
    folder: string,
    content: Pick<Content, 'items' | 'affixes'> & Names,
    getCommit: () => string | undefined = () => undefined,
    now = () => new Date(),
): WorkshopLog => ({
    save(note, changes) {
        try {
            const commit = getCommit();
            const about = { note, commit, at: now().toISOString(), changes };
            return keepInFolder(folder, now(), note, {
                'changes.json': `${JSON.stringify(about, null, 4)}\n`,
                'changes.md': writeChanges(note, commit, changes, content),
            });
        } catch (error) {
            console.warn('Could not save what the workshop sent:', (error as Error).message);
            return undefined;
        }
    },
});

/** On a line of its own, whatever was typed. */
const indent = (text: string) => text.replaceAll('\n', '\n  ');

const writeChange = ({ title, before, after }: ChangeText): string => {
    if (before !== undefined) return `- **${title}:** ${indent(before)} → ${indent(after ?? '')}`;
    return after ? `- **${title}:** ${indent(after)}` : `- **${title}**`;
};

/** A heading for everything that is changed, and what is asked of it below. */
function writeChanges(
    note: string,
    commit: string | undefined,
    changes: readonly Change[],
    content: Pick<Content, 'items' | 'affixes'> & Names,
): string {
    const { items = {}, affixes = {}, itemTags = {}, glossary = {} } = content;
    const defs = { item: items, affix: affixes, tag: itemTags, keyword: glossary, place: {} };
    const getHeading = ({ type, id }: NoteSubject) => {
        const added = changes.find(
            (change) =>
                change.type === 'add' && change.about.type === type && change.about.id === id,
        );
        const { name: given, kind } = added?.type === 'add' ? added.fields : {};
        const known = (defs[type] as Readonly<Record<string, { name: string }>>)[id]?.name;
        const isUnnamed =
            type === 'affix' && given === '' && (kind === 'prefix' || kind === 'suffix');
        const name =
            known ??
            (isUnnamed
                ? getAffixName({ name: '', kind })
                : typeof given === 'string' && given !== ''
                  ? given
                  : undefined);
        return `## ${name === undefined ? '' : `${name}, `}${type} \`${id}\``;
    };
    const byHeading = Map.groupBy(changes, ({ about }) => getHeading(about));
    const sections = [...byHeading].map(
        ([heading, some]) =>
            `${heading}\n\n${some.map((change) => writeChange(describeChange(change, content))).join('\n')}\n`,
    );
    const count = `${changes.length} change${changes.length === 1 ? '' : 's'}`;
    const base = commit === undefined ? '' : `, made on commit ${commit}`;
    return `# From the item workshop\n\n${count}${base}.\n\n${note ? `${note}\n\n` : ''}${sections.join('\n')}`;
}
