import type { ChangeText, Names } from '../net/workshopChangeText.ts';
import { describeChange, getAffixName } from '../net/workshopChangeText.ts';
import type { Change, NoteSubject } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import type { ChangeLog } from './changeLog.ts';
import { createChangeLog } from './changeLog.ts';

export type WorkshopLog = ChangeLog<Change>;

/** Keeps what the item workshop sends, see `createChangeLog`. */
export const createWorkshopLog = (
    folder: string,
    content: Pick<Content, 'items' | 'affixes'> & Names,
    getCommit?: () => string | undefined,
    now?: () => Date,
): WorkshopLog =>
    createChangeLog(
        folder,
        'item workshop',
        (changes) => writeChanges(changes, content),
        getCommit,
        now,
    );

/** On a line of its own, whatever was typed. */
const indent = (text: string) => text.replaceAll('\n', '\n  ');

const writeChange = ({ title, before, after }: ChangeText): string => {
    if (before !== undefined) return `- **${title}:** ${indent(before)} → ${indent(after ?? '')}`;
    return after ? `- **${title}:** ${indent(after)}` : `- **${title}**`;
};

/** A heading for everything that is changed, and what is asked of it below. */
function writeChanges(
    changes: readonly Change[],
    content: Pick<Content, 'items' | 'affixes'> & Names,
): string {
    const { items = {}, affixes = {}, itemTags = {}, glossary = {} } = content;
    const defs = {
        ...{ item: items, affix: affixes, tag: itemTags, keyword: glossary },
        // These go by their names in the code.
        ...{ place: {}, outfit: {} },
    };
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
    return sections.join('\n');
}
