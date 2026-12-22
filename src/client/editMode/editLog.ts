import { formatWording } from './wording.ts';

/** Where something of the interface is. */
export interface Place {
    /** A path of ids and classes, which also finds it on the page. */
    where: string;
    /** Whose it is, such as `skill spearThrust`. */
    about?: string;
    /** On screen, in pixels. */
    rect: { x: number; y: number; width: number; height: number };
}

/** New words for a text, wherever it is shown. */
export interface TextEdit extends Place {
    type: 'text';
    /** `Wording.key` of the text in the code. */
    id: string;
    /** The words around its values, as in `Wording.runs`. */
    from: readonly string[];
    to: readonly string[];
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

export function describeEdit(edit: Edit): string {
    const what =
        edit.type === 'text'
            ? `"${formatWording(edit.from, edit.values)}" → "${formatWording(edit.to, edit.values)}"`
            : `Note: ${edit.note}`;
    return `${what} · ${edit.about === undefined ? '' : `${edit.about}, `}${edit.where}`;
}

/**
 * The edits made in the game, kept in `storage` so that they survive a reload. It remembers every
 * change, so that they can be taken back one by one. `onChange` hears of each.
 */
export function createEditLog(
    storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
    onChange: () => void = () => {},
) {
    const load = (): Change[] => {
        try {
            const stored: unknown = JSON.parse(storage.getItem(STORED_AS) ?? '[]');
            return Array.isArray(stored) ? (stored as Change[]) : [];
        } catch {
            return [];
        }
    };
    const keyOf = ({ type, id }: Pick<Change, 'type' | 'id'>) => `${type} ${id}`;
    let changes = load();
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
    };
}

export type EditLog = ReturnType<typeof createEditLog>;
