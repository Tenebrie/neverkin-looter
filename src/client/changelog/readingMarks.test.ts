import { describe, expect, it } from 'vitest';
import type { ChangeVersion } from './changelog.ts';
import { createMarkingGesture, listBetween } from './markingGesture.ts';
import { createReadingMarks } from './readingMarks.ts';

const version = (name: string, ...texts: string[]): ChangeVersion => ({
    name,
    parts: [{ groups: [{ name: 'Items', changes: texts.map((text) => ({ text })) }] }],
});

function createStorage(before: Record<string, string> = {}) {
    const kept = new Map(Object.entries(before));
    return {
        kept,
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => void kept.set(key, value),
    };
}

const VERSIONS = [version('Current', 'a', 'b', 'c', 'd'), version('Old', 'x', 'y')];
const ALL = ['a', 'b', 'c', 'd', 'x', 'y'];

describe('reading marks', () => {
    const listUnread = (marks: { isRead: (text: string) => boolean }, texts = ALL) =>
        texts.filter((text) => !marks.isRead(text));

    it('begin with only the newest version unread', () => {
        expect(listUnread(createReadingMarks(createStorage(), VERSIONS))).toEqual([
            ...['a', 'b', 'c', 'd'],
        ]);
    });

    it('are kept, and can be taken back', () => {
        const storage = createStorage();
        createReadingMarks(storage, VERSIONS).mark(['a', 'c'], true);
        const marks = createReadingMarks(storage, VERSIONS);
        expect(listUnread(marks)).toEqual(['b', 'd']);
        marks.mark(['c', 'x'], false);
        expect(listUnread(createReadingMarks(storage, VERSIONS))).toEqual(['b', 'c', 'd', 'x']);
    });

    it('outlast changes that move, new ones, and a new version', () => {
        const storage = createStorage();
        createReadingMarks(storage, VERSIONS).mark(['a'], true);
        const later = [version('Current', 'n'), version('Next', 'd', 'c', 'a', 'b2'), VERSIONS[1]!];
        const marks = createReadingMarks(storage, later);
        // One that was reworded is unread, and so is what was never read before its version ended.
        expect(listUnread(marks, ['n', 'd', 'c', 'a', 'b2', 'x', 'y'])).toEqual([
            ...['n', 'd', 'c', 'b2'],
        ]);
    });

    it('stay unread if nothing was marked before the version ended', () => {
        const storage = createStorage();
        createReadingMarks(storage, VERSIONS);
        const later = [version('Current', 'n'), ...VERSIONS];
        expect(listUnread(createReadingMarks(storage, later))).toEqual(['a', 'b', 'c', 'd']);
    });

    it('keep what another tab has marked', () => {
        const storage = createStorage();
        const [one, other] = [
            createReadingMarks(storage, VERSIONS),
            createReadingMarks(storage, VERSIONS),
        ];
        one.mark(['a'], true);
        other.mark(['b'], true);
        expect(listUnread(createReadingMarks(storage, VERSIONS))).toEqual(['c', 'd']);
    });

    it.each(['{', '7', 'null'])('begin anew if %s is stored', (stored) => {
        const storage = createStorage({ 'entailorment-changes-read': stored });
        expect(listUnread(createReadingMarks(storage, VERSIONS))).toEqual(['a', 'b', 'c', 'd']);
    });
});

describe('marking with the mouse', () => {
    const start = (shown = ALL) => {
        const marks = createReadingMarks(createStorage(), VERSIONS);
        const gesture = createMarkingGesture({ marks, listShown: () => shown });
        const click = (text: string, withShift = false) => {
            gesture.press(text, withShift);
            gesture.release();
        };
        return { gesture, click, listRead: () => ALL.filter((text) => marks.isRead(text)) };
    };

    it('turns one around with a click', () => {
        const { click, listRead } = start();
        click('b');
        expect(listRead()).toEqual(['b', 'x', 'y']);
        click('b');
        expect(listRead()).toEqual(['x', 'y']);
    });

    it('makes everything that it is dragged over the same, once it is let go', () => {
        const { gesture, click, listRead } = start();
        click('b');
        gesture.press('d', false);
        gesture.moveTo('a');
        expect(listRead()).toEqual(['b', 'x', 'y']);
        expect(gesture.pending).toEqual({ texts: new Set(['a', 'b', 'c', 'd']), isRead: true });
        // Back again, which leaves out the first.
        gesture.moveTo('b');
        gesture.release();
        expect(listRead()).toEqual(['b', 'c', 'd', 'x', 'y']);
        expect(gesture.isGoing).toBe(false);
    });

    it('marks nothing if it is cancelled', () => {
        const { gesture, listRead } = start();
        gesture.press('a', false);
        gesture.moveTo('d');
        gesture.cancel();
        gesture.release();
        expect(listRead()).toEqual(['x', 'y']);
    });

    it('goes on from the last one with Shift, and does the same', () => {
        const { click, listRead } = start();
        click('a');
        click('c', true);
        expect(listRead()).toEqual(['a', 'b', 'c', 'x', 'y']);
        click('b');
        click('x', true);
        expect(listRead()).toEqual(['a', 'y']);
    });

    it('is a click with Shift, if there was none before', () => {
        const { click, listRead } = start();
        click('c', true);
        expect(listRead()).toEqual(['c', 'x', 'y']);
    });

    it('leaves out what isn’t shown', () => {
        const { click, listRead } = start(['a', 'd']);
        click('a');
        click('d', true);
        expect(listRead()).toEqual(['a', 'd', 'x', 'y']);
    });

    it('finds what is between two, in either direction', () => {
        expect(listBetween(ALL, 'b', 'd')).toEqual(['b', 'c', 'd']);
        expect(listBetween(ALL, 'd', 'b')).toEqual(['b', 'c', 'd']);
        expect(listBetween(ALL, 'gone', 'b')).toEqual(['b']);
    });
});
