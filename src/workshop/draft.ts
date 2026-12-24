import type { Change, DraftEntry } from '../net/workshopChanges.ts';
import { toChange } from '../net/workshopChanges.ts';
import { isSameValue } from './definitionFields.ts';
import { getLineShape } from './lineWording.ts';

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
        return isSameValue(change.from, change.to);
    if (change.type === 'note') return change.note.trim() === '';
    return change.type === 'drawing' && change.verdict === 'comment' && change.note.trim() === '';
}

/** Turns what an earlier version of the workshop kept into what it would keep now. */
export type UpgradeEntries = (entries: readonly unknown[]) => readonly unknown[];

function readEntries(stored: string | null, upgrade: UpgradeEntries): DraftEntry[] {
    try {
        const entries: unknown = JSON.parse(stored ?? '[]');
        if (!Array.isArray(entries)) return [];
        const now = upgrade(entries) as readonly (Record<string, unknown> | null)[];
        return now.flatMap((entry): DraftEntry[] => {
            // Nothing says that this is what was kept.
            const change = toChange(entry?.change);
            const sentIn = entry?.sentIn;
            if (!change || isIdle(change)) return [];
            return [{ change, ...(typeof sentIn === 'string' && { sentIn }) }];
        });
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
    upgrade: UpgradeEntries = (entries) => entries,
) {
    let entries = readEntries(storage.getItem(STORED_AS), upgrade);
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
    const without = (some: readonly DraftEntry[], key: string) =>
        some.filter(({ change }) => getChangeKey(change) !== key);
    /** These with a change in place of an earlier one of the same. One that asks for nothing goes. */
    const withChange = (some: readonly DraftEntry[], change: Change): DraftEntry[] => {
        const key = getChangeKey(change);
        const at = some.findIndex((entry) => getChangeKey(entry.change) === key);
        if (isIdle(change)) return without(some, key);
        // In its place, so that a list of them doesn't move while one is typed.
        return at >= 0 ? some.with(at, { change }) : [...some, { change }];
    };

    return {
        list: (): readonly DraftEntry[] => entries,
        find: (key: string): DraftEntry | undefined =>
            entries.find(({ change }) => getChangeKey(change) === key),
        /** Makes a change, in place of an earlier one of the same. One that asks for nothing goes. */
        set(change: Change): void {
            const next = withChange(entries, change);
            if (isIdle(change) && next.length === entries.length) return;
            step(next, getChangeKey(change));
        },
        /** Makes several that belong together, and takes back some, as one step. */
        replaceAll(changes: readonly Change[], gone: readonly string[] = []): void {
            step(changes.reduce(withChange, gone.reduce(without, [...entries])));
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
            entries = readEntries(storage.getItem(STORED_AS), upgrade);
            steps.length = 0;
            typing = undefined;
            onChange();
        },
    };
}

export type Draft = ReturnType<typeof createDraft>;
