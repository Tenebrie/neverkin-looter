import type { Completion } from '../../terminal/completion.ts';
import { takeSuggestion } from '../../terminal/completion.ts';
import type { TerminalHistory } from './terminalHistory.ts';

/** The keys that mean something here. All others only change the text. */
export type EditorKey = 'Tab' | 'ArrowUp' | 'ArrowDown' | 'Enter';

export interface LineEditor {
    readonly line: string;
    readonly cursor: number;
    /** What the list offers. Empty while it is closed. */
    readonly completion: Completion | undefined;
    /** The entry of the list that is marked, if the player has stepped into it. */
    readonly marked: number | undefined;
    /** Call when the text or the cursor changed by typing. */
    type(line: string, cursor: number): void;
    /** Returns the line to run, if the key asks for that. */
    press(key: EditorKey): string | undefined;
    /** Takes an entry of the list, such as with a click. */
    take(index: number): void;
}

/**
 * What the keys do to the line being typed, apart from how it looks. The arrows are shared as in the
 * address bar of a browser: ↓ steps into the list, and ↑ comes back out of it at the top. Otherwise
 * they go through the history, as in a shell. A line from the history opens no list, so going on
 * with the arrows goes on through the history.
 */
export function createLineEditor(
    history: TerminalHistory,
    complete: (line: string, cursor: number) => Completion,
): LineEditor {
    let line = '';
    let cursor = 0;
    let completion: Completion | undefined;
    let marked: number | undefined;
    /** How many lines back in the history we are. 0 is the line being typed. */
    let back = 0;
    /** What was being typed before going back. */
    let draft = '';

    const close = () => {
        completion = undefined;
        marked = undefined;
    };
    const open = () => {
        marked = undefined;
        const found = complete(line, cursor);
        const [only, ...others] = found.suggestions;
        const isTyped =
            others.length === 0 &&
            only?.of === undefined &&
            only?.value === line.slice(found.from, found.to);
        completion = isTyped ? { ...found, suggestions: [] } : found;
    };
    const set = (text: string, at = text.length) => {
        line = text;
        cursor = at;
    };
    const take = (index: number) => {
        const suggestion = completion?.suggestions[index];
        if (!completion || !suggestion) return;
        const taken = takeSuggestion(line, completion, suggestion);
        set(taken.line, taken.cursor);
        back = 0;
        open();
    };
    const recall = (steps: number) => {
        const { lines } = history;
        const next = Math.min(lines.length, Math.max(0, back + steps));
        if (next === back) return;
        if (back === 0) draft = line;
        back = next;
        set(back === 0 ? draft : (lines[lines.length - back] ?? ''));
        close();
        if (back === 0 && line !== '') open();
    };

    return {
        get line() {
            return line;
        },
        get cursor() {
            return cursor;
        },
        get completion() {
            return completion;
        },
        get marked() {
            return marked;
        },
        type(text, at) {
            // Moving through a line from the history isn't typing yet.
            if (text === line && back > 0) {
                cursor = at;
                return;
            }
            set(text, at);
            back = 0;
            if (text === '') close();
            else open();
        },
        take,
        press(key) {
            const count = completion?.suggestions.length ?? 0;
            if (key === 'Tab') {
                if (count > 0) take(marked ?? 0);
                else {
                    open();
                    if (completion?.suggestions.length === 1) take(0);
                }
            } else if (key === 'ArrowDown') {
                if (count > 0) marked = Math.min(count - 1, (marked ?? -1) + 1);
                else recall(-1);
            } else if (key === 'ArrowUp') {
                if (marked === undefined) recall(1);
                else marked = marked > 0 ? marked - 1 : undefined;
            } else if (marked !== undefined) take(marked);
            else {
                const run = line;
                history.add(run);
                set('');
                back = 0;
                draft = '';
                close();
                return run;
            }
            return undefined;
        },
    };
}
