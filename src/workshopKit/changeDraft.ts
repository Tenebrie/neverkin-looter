// What the tools keep of what is changed in them, until and after it is sent.

/** How many steps can be taken back. */
const STEPS_KEPT = 200;

/** A change in a draft, and the folder that it was sent in, once it was. */
export interface DraftedChange<Change> {
    change: Change;
    sentIn?: string;
}

/** What a draft has to know about the changes in it. */
export interface DraftRules<Change> {
    /** Where the browser keeps it, which tells other tabs apart that change it. */
    storedAs: string;
    /** A change that was kept, or undefined for anything malformed. */
    toChange: (value: unknown) => Change | undefined;
    /** The same for changes that replace each other, such as two of the same field. */
    getKey: (change: Change) => string;
    /** Whether it asks for nothing, such as a field that is again as it was. */
    isIdle: (change: Change) => boolean;
}

/** Turns what an earlier version of the workshop kept into what it would keep now. */
export type UpgradeEntries = (entries: readonly unknown[]) => readonly unknown[];

function readEntries<Change>(
    { toChange, isIdle }: DraftRules<Change>,
    stored: string | null,
    upgrade: UpgradeEntries,
): DraftedChange<Change>[] {
    try {
        const entries: unknown = JSON.parse(stored ?? '[]');
        if (!Array.isArray(entries)) return [];
        const now = upgrade(entries) as readonly (Record<string, unknown> | null)[];
        return now.flatMap((entry): DraftedChange<Change>[] => {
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
 * Every change made in a tool, one for each thing that can be changed, in the order they were
 * last made. Kept in `storage`, so that they survive a reload. `onChange` hears of each.
 */
export function createChangeDraft<Change>(
    rules: DraftRules<Change>,
    storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
    onChange: () => void = () => {},
    upgrade: UpgradeEntries = (entries) => entries,
) {
    const { storedAs, getKey, isIdle } = rules;
    type Entry = DraftedChange<Change>;
    let entries = readEntries(rules, storage.getItem(storedAs), upgrade);
    /** What there was before each step. */
    const steps: (readonly Entry[])[] = [];
    /** What there was after each step that was taken back, the last one at the end. */
    const undone: (readonly Entry[])[] = [];
    /** The change that is still being typed, whose letters are one step together. */
    let typing: string | undefined;

    const replace = (next: Entry[]) => {
        entries = next;
        if (entries.length === 0) storage.removeItem(storedAs);
        else storage.setItem(storedAs, JSON.stringify(entries));
        onChange();
    };
    const step = (next: Entry[], key?: string) => {
        if (key === undefined || key !== typing) {
            steps.push(entries);
            if (steps.length > STEPS_KEPT) steps.shift();
        }
        undone.length = 0;
        typing = key;
        replace(next);
    };
    const without = (some: readonly Entry[], key: string) =>
        some.filter(({ change }) => getKey(change) !== key);
    /** These with a change in place of an earlier one of the same. One that asks for nothing goes. */
    const withChange = (some: readonly Entry[], change: Change): Entry[] => {
        const key = getKey(change);
        const at = some.findIndex((entry) => getKey(entry.change) === key);
        if (isIdle(change)) return without(some, key);
        // In its place, so that a list of them doesn't move while one is typed.
        return at >= 0 ? some.with(at, { change }) : [...some, { change }];
    };

    return {
        list: (): readonly Entry[] => entries,
        find: (key: string): Entry | undefined =>
            entries.find(({ change }) => getKey(change) === key),
        /** Makes a change, in place of an earlier one of the same. One that asks for nothing goes. */
        set(change: Change): void {
            const next = withChange(entries, change);
            if (isIdle(change) && next.length === entries.length) return;
            step(next, getKey(change));
        },
        /** Makes several that belong together, and takes back some, as one step. */
        replaceAll(changes: readonly Change[], gone: readonly string[] = []): void {
            step(changes.reduce(withChange, gone.reduce(without, [...entries])));
        },
        /** Takes back these changes, whenever they were made. */
        remove(...keys: readonly string[]): void {
            const next = entries.filter(({ change }) => !keys.includes(getKey(change)));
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
            undone.push(entries);
            replace([...before]);
            return true;
        },
        /** Makes the step again that was taken back last, and says whether there was one. */
        redo(): boolean {
            const after = undone.pop();
            typing = undefined;
            if (!after) return false;
            steps.push(entries);
            replace([...after]);
            return true;
        },
        get canUndo() {
            return steps.length > 0;
        },
        get canRedo() {
            return undone.length > 0;
        },
        /** Remembers which folder these were sent in. Changed again, they are to be sent again. */
        markSent(sent: readonly Change[], sentIn: string): void {
            // Taking back a step mustn't forget it.
            steps.length = 0;
            undone.length = 0;
            typing = undefined;
            replace(
                entries.map((entry) =>
                    sent.includes(entry.change) ? { change: entry.change, sentIn } : entry,
                ),
            );
        },
        /** Reads what another tab has kept. */
        reload(): void {
            entries = readEntries(rules, storage.getItem(storedAs), upgrade);
            steps.length = 0;
            undone.length = 0;
            typing = undefined;
            onChange();
        },
    };
}
