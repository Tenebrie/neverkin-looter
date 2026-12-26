import type { Content } from './wording.ts';
import { formatContent, getLeftOut, isEmptied, joinWords } from './wording.ts';

/** Where something of the interface is. */
export interface Place {
    /** A path of ids and classes, which also finds it on the page. */
    where: string;
    /** Whose it is, such as `skill aerialSlam`. */
    about?: string;
    /** On screen, in pixels. */
    rect: { x: number; y: number; width: number; height: number };
}

/** New words for a text, wherever it is shown. */
export interface TextEdit extends Place {
    type: 'text';
    /** `Wording.key` of the text in the code. */
    id: string;
    /** What the code says. */
    was: Content;
    /** What it says instead. Nothing if it was removed. */
    now: Content;
    /** The values it had when it was edited, only to show what they are. */
    values: readonly string[];
}

/** A note pinned to an element. */
export interface NoteEdit extends Place {
    type: 'note';
    /** The same as `where`. */
    id: string;
    note: string;
    /** What the element says, if anything. */
    says?: string;
}

export type Edit = TextEdit | NoteEdit;
/** Something that was edited, or that is as in the code again. */
type Change = Edit | { type: Edit['type']; id: string; isRemoved: true };

const STORED_AS = 'entailorment-edits';
/** What was played when they were made. */
const GAME_STORED_AS = 'entailorment-edits-game';

/** How edits were stored at first: only the words around the values, all of which stayed. */
interface OldTextEdit extends Omit<TextEdit, 'was' | 'now'> {
    from: readonly string[];
    to: readonly string[];
}

const putValuesBetween = (runs: readonly string[]): Content =>
    joinWords(runs.flatMap((run, index) => (index === 0 ? [run] : [index - 1, run])));

/** Reads what was stored, also in the old form. Undefined if it is neither. */
function readChange(stored: Change | OldTextEdit): Change | undefined {
    if ('isRemoved' in stored || stored.type === 'note') return stored;
    if ('now' in stored) return Array.isArray(stored.now) ? stored : undefined;
    if (!Array.isArray(stored.from) || !Array.isArray(stored.to)) return undefined;
    const { from, to, ...rest } = stored;
    return { ...rest, was: putValuesBetween(from), now: putValuesBetween(to) };
}

export function describeEdit(edit: Edit): string {
    const at = `${edit.about === undefined ? '' : `${edit.about}, `}${edit.where}`;
    if (edit.type === 'note') return `Note: ${edit.note} · ${at}`;
    const { was, now, values } = edit;
    const before = `"${formatContent(was, values)}"`;
    if (isEmptied(now)) return `Removed: ${before} · ${at}`;
    const leftOut = getLeftOut(now, values).map((value) => `{${value}}`);
    const without = leftOut.length > 0 ? `, without ${leftOut.join(' ')}` : '';
    const after = formatContent(now, values).replaceAll('\n', ' ⏎ ');
    return `${before} → "${after}"${without} · ${at}`;
}

/**
 * The edits made in the game, kept in `storage` so that they survive a reload of the page. It remembers every
 * change, so that they can be taken back one by one. `onChange` hears of each.
 */
export function createEditLog(
    storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
    onChange: () => void = () => {},
) {
    const load = (): Change[] => {
        try {
            const stored: unknown = JSON.parse(storage.getItem(STORED_AS) ?? '[]');
            if (!Array.isArray(stored)) return [];
            return (stored as (Change | OldTextEdit)[]).flatMap(
                (change) => readChange(change) ?? [],
            );
        } catch {
            return [];
        }
    };
    const keyOf = ({ type, id }: Pick<Change, 'type' | 'id'>) => `${type} ${id}`;
    let changes = load();
    let game = storage.getItem(GAME_STORED_AS);
    let current = new Map<string, Edit>();
    const apply = () => {
        current = new Map();
        for (const change of changes) {
            // Again at the end, so that they are in the order they were last changed.
            current.delete(keyOf(change));
            if (!('isRemoved' in change)) current.set(keyOf(change), change);
        }
    };
    const save = () => {
        apply();
        if (changes.length === 0) storage.removeItem(STORED_AS);
        else storage.setItem(STORED_AS, JSON.stringify(changes));
        onChange();
    };
    apply();

    return {
        list: (): Edit[] => [...current.values()],
        getText(key: string): TextEdit | undefined {
            const edit = current.get(keyOf({ type: 'text', id: key }));
            return edit?.type === 'text' ? edit : undefined;
        },
        getNote(where: string): NoteEdit | undefined {
            const edit = current.get(keyOf({ type: 'note', id: where }));
            return edit?.type === 'note' ? edit : undefined;
        },
        set(edit: Edit): void {
            changes = [...changes, edit];
            save();
        },
        /** Puts something back as in the code. */
        remove(type: Edit['type'], id: string): void {
            if (!current.has(keyOf({ type, id }))) return;
            changes = [...changes, { type, id, isRemoved: true }];
            save();
        },
        /** Takes the last change back, and returns what it changed. */
        undo(): Edit | undefined {
            const last = changes.at(-1);
            if (!last) return undefined;
            const before = current.get(keyOf(last));
            changes = changes.slice(0, -1);
            save();
            return before ?? current.get(keyOf(last));
        },
        clear(): void {
            changes = [];
            save();
        },
        /** Forgets all edits that were made in another game than this one. */
        keepOnlyFor(now: string): void {
            if (now === game) return;
            game = now;
            storage.setItem(GAME_STORED_AS, now);
            if (changes.length === 0) return;
            changes = [];
            save();
        },
    };
}

export type EditLog = ReturnType<typeof createEditLog>;
