import type { Change } from '../net/workshopChanges.ts';
import { toChange } from '../net/workshopChanges.ts';
import { getLineShape } from './lineWording.ts';

/** A change in the draft, and the folder that it was sent in, once it was. */
export interface DraftEntry {
    change: Change;
    sentIn?: string;
}

/** Where the browser keeps it, which tells other tabs apart that change it. */
export const STORED_AS = 'entailorment-workshop';
/** How many steps can be taken back. */
const STEPS_KEPT = 200;

/** The same for changes that replace each other, such as two of the same field. */
export function getChangeKey(change: Change): string {
    const { type, about } = change;
    const subject = `${type} ${about.type} ${about.id}`;
    if (change.type === 'field') return `${subject} ${change.field}`;
    if (change.type === 'text') return `${subject} ${getLineShape(change.from)}`;
    if (change.type === 'drawing') return `${subject} ${change.run} ${change.file}`;
    return subject;
}

/** Whether it asks for nothing, such as a field that is again as it was. */
function isIdle(change: Change): boolean {
    if (change.type === 'field' || change.type === 'text')
        return JSON.stringify(change.from) === JSON.stringify(change.to);
    if (change.type === 'note') return change.note.trim() === '';
    return change.type === 'drawing' && change.verdict === 'comment' && change.note.trim() === '';
}

function readEntries(stored: string | null): DraftEntry[] {
    try {
        const entries: unknown = JSON.parse(stored ?? '[]');
        if (!Array.isArray(entries)) return [];
        return (entries as (Partial<Record<keyof DraftEntry, unknown>> | null)[]).flatMap(
            (entry): DraftEntry[] => {
                // An earlier version of the workshop may have kept something else.
                const change = toChange(entry?.change);
                const sentIn = entry?.sentIn;
                if (!change) return [];
                return [{ change, ...(typeof sentIn === 'string' && { sentIn }) }];
            },
        );
    } catch {
        return [];
    }
}

/**
 * Every change made in the workshop, one for each thing that can be changed, in the order they were
 * last made. Kept in `storage`, so that they survive a reload. `onChange` hears of each.
 */
export function createDraft(
    storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
    onChange: () => void = () => {},
) {
    let entries = readEntries(storage.getItem(STORED_AS));
    /** What there was before each step. */
    const steps: (readonly DraftEntry[])[] = [];
    /** The change that is still being typed, whose letters are one step together. */
    let typing: string | undefined;

    const replace = (next: DraftEntry[]) => {
        entries = next;
        if (entries.length === 0) storage.removeItem(STORED_AS);
        else storage.setItem(STORED_AS, JSON.stringify(entries));
        onChange();
    };
    const step = (next: DraftEntry[], key?: string) => {
        if (key === undefined || key !== typing) {
            steps.push(entries);
            if (steps.length > STEPS_KEPT) steps.shift();
        }
        typing = key;
        replace(next);
    };
    const without = (key: string) => entries.filter(({ change }) => getChangeKey(change) !== key);

    return {
        list: (): readonly DraftEntry[] => entries,
        find: (key: string): DraftEntry | undefined =>
            entries.find(({ change }) => getChangeKey(change) === key),
        /** Makes a change, in place of an earlier one of the same. One that asks for nothing goes. */
        set(change: Change): void {
            const key = getChangeKey(change);
            const at = entries.findIndex((entry) => getChangeKey(entry.change) === key);
            if (isIdle(change)) {
                if (at >= 0) step(without(key), key);
                return;
            }
            // In its place, so that a list of them doesn't move while one is typed.
            if (at >= 0) step(entries.with(at, { change }), key);
            else step([...entries, { change }], key);
        },
        /** Takes back these changes, whenever they were made. */
        remove(...keys: readonly string[]): void {
            const next = entries.filter(({ change }) => !keys.includes(getChangeKey(change)));
            if (next.length < entries.length) step(next);
        },
        /** What is typed next is a step of its own. */
        settle(): void {
            typing = undefined;
        },
        /** Takes back the last step, and says whether there was one. */
        undo(): boolean {
            const before = steps.pop();
            typing = undefined;
            if (!before) return false;
            replace([...before]);
            return true;
        },
        /** Remembers which folder these were sent in. Changed again, they are to be sent again. */
        markSent(sent: readonly Change[], sentIn: string): void {
            // Taking back a step mustn't forget it.
            steps.length = 0;
            typing = undefined;
            replace(
                entries.map((entry) =>
                    sent.includes(entry.change) ? { change: entry.change, sentIn } : entry,
                ),
            );
        },
        /** Reads what another tab has kept. */
        reload(): void {
            entries = readEntries(storage.getItem(STORED_AS));
            steps.length = 0;
            typing = undefined;
            onChange();
        },
    };
}

export type Draft = ReturnType<typeof createDraft>;
