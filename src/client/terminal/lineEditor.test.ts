import { beforeEach, describe, expect, it } from 'vitest';
import { findMatches } from '../../terminal/matching.ts';
import type { LineEditor } from './lineEditor.ts';
import { createLineEditor } from './lineEditor.ts';
import { createTerminalHistory } from './terminalHistory.ts';

const createStorage = () => {
    const items = new Map<string, string>();
    return {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => void items.set(key, value),
    };
};

const names = ['spawn', 'skill', 'heal', 'help'].map((value) => ({ value }));
let storage: ReturnType<typeof createStorage>;
let editor: LineEditor;
const create = () =>
    createLineEditor(createTerminalHistory(storage), (line, cursor) => ({
        ...{ from: 0, to: cursor },
        suggestions: line.includes(' ') ? [] : findMatches(line, names),
    }));
const type = (text: string) => editor.type(text, text.length);
const offered = () => editor.completion?.suggestions.map(({ value }) => value) ?? [];

beforeEach(() => {
    storage = createStorage();
    editor = create();
    for (const line of ['pos', 'heal', 'level 3']) {
        type(line);
        expect(editor.press('Enter')).toBe(line);
    }
});

describe('the arrows', () => {
    it('go through the history, and back to what was being typed', () => {
        const seen = (['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown'] as const).map(
            (key) => {
                editor.press(key);
                return editor.line;
            },
        );
        expect(seen).toEqual(['level 3', 'heal', 'pos', 'pos', 'heal']);
        // A line from the history opens no list, which would take the arrows.
        expect(offered()).toEqual([]);
        editor.press('ArrowDown');
        editor.press('ArrowDown');
        expect(editor.line).toBe('');
    });

    it('step into the list and out of it, and then on into the history', () => {
        type('s');
        expect(offered()).toEqual(['spawn', 'skill']);
        expect(editor.marked).toBeUndefined();
        for (const expected of [0, 1, 1]) {
            editor.press('ArrowDown');
            expect(editor.marked).toBe(expected);
        }
        editor.press('ArrowUp');
        editor.press('ArrowUp');
        expect(editor.marked).toBeUndefined();
        expect(editor.line).toBe('s');
        editor.press('ArrowUp');
        expect(editor.line).toBe('level 3');
        editor.press('ArrowDown');
        expect(editor.line).toBe('s');
        expect(offered()).toEqual(['spawn', 'skill']);
    });
});

describe('Tab and Enter', () => {
    it('Tab takes the first, or the one that is marked', () => {
        type('s');
        editor.press('Tab');
        expect(editor.line).toBe('spawn ');
        type('s');
        editor.press('ArrowDown');
        editor.press('ArrowDown');
        editor.press('Tab');
        expect(editor.line).toBe('skill ');
        expect(editor.cursor).toBe(6);
    });

    it('Tab lists everything on an empty line', () => {
        editor.press('Tab');
        expect(offered()).toEqual(['spawn', 'skill', 'heal', 'help']);
        expect(editor.line).toBe('');
    });

    it('Enter runs the line as it is typed, unless something is marked', () => {
        type('s');
        expect(editor.press('Enter')).toBe('s');
        type('s');
        editor.press('ArrowDown');
        expect(editor.press('Enter')).toBeUndefined();
        expect(editor.line).toBe('spawn ');
        expect(editor.press('Enter')).toBe('spawn ');
        expect(editor.line).toBe('');
    });
});

it('keeps the history for the next page, without repeats and empty lines', () => {
    for (const line of ['level 3', 'level 3', '  ']) {
        type(line);
        editor.press('Enter');
    }
    editor = create();
    editor.press('ArrowUp');
    expect(editor.line).toBe('level 3');
    editor.press('ArrowUp');
    expect(editor.line).toBe('heal');
});
