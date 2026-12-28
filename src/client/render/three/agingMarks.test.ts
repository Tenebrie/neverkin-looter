import { describe, expect, it } from 'vitest';
import type { AgingMark, NewMark } from './agingMarks.ts';
import { createAgingMarks } from './agingMarks.ts';

const FRAME = 1 / 60;
const TIMES = { lasts: { least: 2, perWeight: 4 }, fades: 1.5, cools: 0.5 };
const theme = { hot: 0xffffff, main: 0xff8000, deep: 0x400000 };

const createMark = (own: Partial<NewMark> = {}): NewMark => ({
    ...{ x: 0, y: 0, radius: 1, angle: 0, weight: 1, strength: 1, seed: 1, theme },
    ...own,
});
const create = (limits: { most: number; capacity: number } = { most: 4, capacity: 6 }) => {
    const marks = createAgingMarks({ ...TIMES, ...limits });
    return {
        ...marks,
        /** Lets time pass in frames, and calls back with what there is in each. */
        run(seconds: number, look: (kept: readonly AgingMark[]) => void = () => undefined) {
            for (let left = seconds; left > 0; left -= FRAME) look(marks.advance(FRAME));
            return marks.advance(0);
        },
    };
};

describe('a mark', () => {
    it('comes in and goes without a jump, and then is gone', () => {
        const marks = create();
        marks.lay(createMark());
        const seen: number[] = [0];
        const left = marks.run(7, ([one]) => seen.push(one?.shown ?? 0));
        const jumps = seen.slice(1).map((shown, index) => Math.abs(shown - (seen[index] ?? 0)));
        expect(Math.max(...seen)).toBeGreaterThan(0.99);
        expect(Math.max(...jumps)).toBeLessThan(0.35);
        expect(left).toEqual([]);
    });

    it('stays where it was made', () => {
        const marks = create();
        marks.lay(createMark({ x: 3, y: -2 }));
        expect(marks.run(1)).toMatchObject([{ x: 3, y: -2, radius: 1 }]);
    });

    it('stays longer if it was heavy', () => {
        const marks = create();
        marks.lay(createMark({ weight: 0.2, seed: 1 }));
        marks.lay(createMark({ weight: 1, seed: 2, x: 9 }));
        expect(marks.run(4)).toMatchObject([{ seed: 2 }]);
    });

    it('goes dark long before it goes', () => {
        const marks = create();
        marks.lay(createMark());
        expect(marks.run(0.2)[0]?.heat).toBeGreaterThan(0.5);
        const [later] = marks.run(3);
        expect(later?.heat).toBeLessThan(0.01);
        expect(later?.shown).toBeGreaterThan(0.99);
    });
});

describe('another one in the same place', () => {
    it('makes it heavier, and keeps it there', () => {
        const marks = create();
        for (let shot = 0; shot < 40; shot++) {
            marks.lay(createMark({ weight: 0.2, x: (shot % 3) * 0.1, seed: shot }));
            expect(marks.run(0.25)).toHaveLength(1);
        }
        const [mark] = marks.advance(0);
        expect(mark?.shown).toBeGreaterThan(0.99);
        expect(mark?.weight).toBeGreaterThan(0.5);
        expect(mark?.weight).toBeLessThanOrEqual(1.6);
    });

    it('is a mark of its own if it is much larger', () => {
        const marks = create();
        marks.lay(createMark({ radius: 0.7, weight: 0.2 }));
        marks.lay(createMark({ radius: 2.5 }));
        expect(marks.advance(FRAME)).toHaveLength(2);
    });
});

describe('too many', () => {
    /** Each in a place of its own. */
    const layAll = (marks: ReturnType<typeof create>, count: number, from = 0) => {
        for (let i = from; i < from + count; i++) marks.lay(createMark({ x: i * 5, seed: i }));
    };

    it('at once never go over the capacity, and soon there are as many as there may be', () => {
        const marks = create({ most: 10, capacity: 14 });
        layAll(marks, 80);
        expect(marks.advance(FRAME)).toHaveLength(14);
        expect(marks.run(0.8)).toHaveLength(10);
    });

    it('make the oldest go, softly', () => {
        const marks = create();
        layAll(marks, 4);
        marks.run(1);
        layAll(marks, 1, 4);
        let last = 1;
        let largest = 0;
        const left = marks.run(0.8, (kept) => {
            const shown = kept.find(({ seed }) => seed === 0)?.shown ?? 0;
            largest = Math.max(largest, last - shown);
            last = shown;
        });
        expect(left.map(({ seed }) => seed)).toEqual([1, 2, 3, 4]);
        expect(largest).toBeLessThan(0.1);
    });

    it('make a faint one go before a heavy one that is older', () => {
        const marks = create();
        marks.lay(createMark({ x: -20, weight: 1.6, seed: 100 }));
        marks.run(0.5);
        marks.lay(createMark({ x: -10, weight: 0.2, seed: 200 }));
        layAll(marks, 3);
        expect(marks.run(0.8).map(({ seed }) => seed)).toEqual([100, 0, 1, 2]);
    });
});
