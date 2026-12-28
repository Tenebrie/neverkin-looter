import type { ReadingMarks } from './readingMarks.ts';

/** Everything between two of them, both included, whichever comes first. Only the second if the first is gone. */
export function listBetween(all: readonly string[], from: string, to: string): readonly string[] {
    const [a, b] = [all.indexOf(from), all.indexOf(to)];
    if (a < 0 || b < 0) return [to];
    return all.slice(Math.min(a, b), Math.max(a, b) + 1);
}

/**
 * Marks changes with the mouse. A press turns the one under it around, and all that it is dragged over become the
 * same. With Shift, it does to everything since the last one what was done to that. Nothing is kept until it is let go.
 */
export function createMarkingGesture({
    marks,
    listShown,
}: {
    marks: ReadingMarks;
    /** The texts of those that can be seen, from the top. */
    listShown: () => readonly string[];
}) {
    interface Stretch {
        from: string;
        to: string;
        isRead: boolean;
    }
    let current: Stretch | undefined;
    let last: Pick<Stretch, 'to' | 'isRead'> | undefined;
    const listCurrent = () => (current ? listBetween(listShown(), current.from, current.to) : []);
    return {
        get isGoing() {
            return current !== undefined;
        },
        press(text: string, withShift: boolean): void {
            current =
                withShift && last
                    ? { from: last.to, to: text, isRead: last.isRead }
                    : { from: text, to: text, isRead: !marks.isRead(text) };
        },
        moveTo(text: string): void {
            if (current) current.to = text;
        },
        release(): void {
            if (!current) return;
            marks.mark(listCurrent(), current.isRead);
            last = current;
            current = undefined;
        },
        cancel(): void {
            current = undefined;
        },
        /** Those that would be marked now, and as what. */
        get pending(): { texts: ReadonlySet<string>; isRead: boolean } | undefined {
            return current && { texts: new Set(listCurrent()), isRead: current.isRead };
        },
    };
}
