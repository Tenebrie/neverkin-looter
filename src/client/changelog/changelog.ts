/** What a change can be about, in the order in which they are listed. */
export const CHANGE_GROUPS = [
    ...['Features', 'Balance', 'Skills'],
    ...['New Items', 'New Affixes', 'Items', 'Levels', 'Monsters'],
    ...['Warden', 'Dancer', 'Hexdealer'],
    ...['World', 'Interface', 'Sound', 'Fixes'],
] as const;

/** One thing that changed, for players. */
export interface Change {
    /** What `splitLooks` takes. No two changes say the same, so it also tells them apart. */
    text: string;
    /** What is worth testing about it, in the same way. */
    tries?: string;
}

export interface ChangeGroup {
    name: string;
    changes: readonly Change[];
}

/** What changed in one day, or in all of a version that isn't told by days. */
export interface ChangePart {
    /** Such as `2026-12-28`. */
    day?: string;
    groups: readonly ChangeGroup[];
}

export interface ChangeVersion {
    name: string;
    parts: readonly ChangePart[];
}

/** Every change in some versions, parts or groups, in the order of the file. */
export const listChanges = (versions: readonly ChangeVersion[]): Change[] =>
    versions.flatMap(({ parts }) =>
        parts.flatMap(({ groups }) => groups.flatMap(({ changes }) => changes)),
    );

/** How a piece of a text looks: a `name` is bold, and `code` is something to type. */
export type TextLook = 'plain' | 'name' | 'code';

/** Tells names between two asterisks and code between backticks, such as a command, from the words around them. */
export const splitLooks = (text: string): { text: string; look: TextLook }[] =>
    text
        // Every second part is one of the matches.
        .split(/(`[^`]+`|\*\*[^*]+\*\*)/)
        .map((part, index): { text: string; look: TextLook } => {
            if (index % 2 === 0) return { text: part, look: 'plain' };
            return part.startsWith('`')
                ? { text: part.slice(1, -1), look: 'code' }
                : { text: part.slice(2, -2), look: 'name' };
        })
        .filter((part) => part.text !== '');

const TRY = /^ {2}- Try: (.+)$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Markup that the game doesn't show. */
const MARKUP = /\*|__|\]\(|<\/?\w+>/;

const isRealDay = (day: string): boolean => {
    const date = new Date(day);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day);
};

/** The same with fields that can still grow, while reading. */
interface OpenPart {
    day?: string;
    groups: { name: string; changes: Change[] }[];
}

/**
 * Reads `CHANGELOG.md`: versions, in them days or none, in those groups, and in those one line for each change,
 * which may have a line that starts with `Try:` below it. Whatever comes before the first version is for those who read
 * the file itself. Throws with the number of the line if something isn't as it should be.
 */
export function parseChangelog(file: string): ChangeVersion[] {
    const versions: { name: string; parts: OpenPart[] }[] = [];
    const known = new Set<string>();

    const addVersion = (name: string) => {
        if (versions.some((one) => one.name === name)) throw new Error(`${name} is there twice`);
        versions.push({ name, parts: [] });
    };
    const addDay = (day: string) => {
        const parts = versions.at(-1)?.parts ?? [];
        const before = parts.at(-1);
        if (!isRealDay(day)) throw new Error(`${day} is no day`);
        if (before && before.day === undefined)
            throw new Error('A version has days for all or none');
        if (before?.day !== undefined && before.day <= day)
            throw new Error(`${day} comes after ${before.day}, but the newest day is first`);
        parts.push({ day, groups: [] });
    };
    const addGroup = (name: string, isInDay: boolean) => {
        const place = (CHANGE_GROUPS as readonly string[]).indexOf(name);
        if (place < 0)
            throw new Error(`There is no group ${name}, only ${CHANGE_GROUPS.join(', ')}`);
        const parts = versions.at(-1)?.parts ?? [];
        if (!isInDay && parts.length === 0) parts.push({ groups: [] });
        const part = parts.at(-1);
        if (!part || (part.day !== undefined) !== isInDay)
            throw new Error('A group has #### below a day, and ### below a version without days');
        const before = part.groups.at(-1);
        if (before && (CHANGE_GROUPS as readonly string[]).indexOf(before.name) >= place)
            throw new Error(`${name} comes before ${before.name}`);
        part.groups.push({ name, changes: [] });
    };
    const checkText = (text: string) => {
        if (text.split('`').length % 2 === 0) throw new Error('A backtick is never closed');
        if (splitLooks(text).some((part) => part.look === 'plain' && MARKUP.test(part.text)))
            throw new Error('The game only knows `code` and **names**, and no other markup');
    };
    const addChange = (text: string) => {
        const group = versions.at(-1)?.parts.at(-1)?.groups.at(-1);
        if (!group) throw new Error('A change belongs in a group');
        checkText(text);
        if (known.has(text)) throw new Error('The same change is there already');
        known.add(text);
        group.changes.push({ text });
    };
    const addTry = (text: string) => {
        const change = versions.at(-1)?.parts.at(-1)?.groups.at(-1)?.changes.at(-1);
        if (!change || change.tries !== undefined)
            throw new Error('There is one Try: for a change at most, right below it');
        checkText(text);
        change.tries = text;
    };
    /** Nothing may be left empty, as it would have a heading and a button for nothing. */
    const checkFinished = () => {
        const version = versions.at(-1);
        const part = version?.parts.at(-1);
        const group = part?.groups.at(-1);
        if (version && (!group || group.changes.length === 0))
            throw new Error(
                `There is nothing in ${group?.name ?? part?.day ?? version.name}, which ends here`,
            );
    };

    const readLine = (line: string) => {
        const [, marks = '', title = ''] = /^(#+) (.+)$/.exec(line) ?? [];
        const isDay = DAY.test(title);
        if (marks !== '') {
            const part = versions.at(-1)?.parts.at(-1);
            // A group right below its day is no gap.
            const isFirstGroup = marks === '####' && part?.groups.length === 0;
            const isFirstInVersion = marks === '###' && !part;
            if (!isFirstGroup && !isFirstInVersion) checkFinished();
        }
        if (marks === '##') addVersion(title);
        else if (versions.length === 0 || line.trim() === '') return;
        else if (marks === '###' && isDay) addDay(title);
        else if (marks === '###' || marks === '####') addGroup(title, marks === '####');
        else if (TRY.test(line)) addTry(TRY.exec(line)?.[1] ?? '');
        else if (line.startsWith('- ')) addChange(line.slice(2).trim());
        else throw new Error('It is no heading, no change and no Try:');
    };
    const lines = file.split(/\r?\n/);
    const readAt = (index: number, read: () => void) => {
        try {
            read();
        } catch (error) {
            throw new Error(`CHANGELOG.md, line ${index + 1}: ${(error as Error).message}`, {
                cause: error,
            });
        }
    };
    lines.forEach((line, index) => readAt(index, () => readLine(line)));
    readAt(lines.length - 1, checkFinished);
    if (versions.length === 0) throw new Error('CHANGELOG.md has no versions');
    return versions;
}
