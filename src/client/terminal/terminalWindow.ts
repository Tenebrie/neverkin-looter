import type { Vec2 } from '../../sim/world.ts';
import type { Completion } from '../../terminal/completion.ts';
import { HITBOXES, REPORT } from '../bindings.ts';
import { borrowFocus, create, markAsPanel, markAsTool, markAsPrivate } from '../elements.ts';
import type { EditorKey, LineEditor } from './lineEditor.ts';
import { isTerminalKey } from './terminalKey.ts';

/** What a line of the output is, which decides its colour. */
export type LineStyle = 'command' | 'answer' | 'error';

export interface TerminalWindow {
    readonly isOpen: boolean;
    /** Whether it dims everything behind it, which then doesn't react to the pointer. */
    readonly isShading: boolean;
    /** Whether it does so while it is open. Edit mode works on what is behind it. */
    setShading: (isWanted: boolean) => void;
    print(lines: readonly string[], style: LineStyle): void;
    clear: () => void;
    /** What the title says about values that differ from the code. */
    setReminder(text: string): void;
    toggle(): void;
}

interface OutputLine {
    text: string;
    style: LineStyle;
}

/** Lines that are kept, and how many of them survive a reload. */
const MOST_LINES = 600;
const MOST_STORED = 200;
/** In the tab, so that the output goes on after a reload, and each player has their own. */
const OUTPUT_KEY = 'entailorment-terminal-output';
const OPEN_KEY = 'entailorment-terminal-open';

const EDITOR_KEYS: readonly string[] = [
    'Tab',
    'ArrowUp',
    'ArrowDown',
    'Enter',
] satisfies EditorKey[];

const loadOutput = (): OutputLine[] => {
    try {
        return JSON.parse(sessionStorage.getItem(OUTPUT_KEY) ?? '[]') as OutputLine[];
    } catch {
        return [];
    }
};

/**
 * The terminal as it is drawn: the output, the line being typed, and the list of what it could
 * become below. While it is open, no key reaches the game, except those for reports and debugging. It
 * dims everything behind it, and keeps the pointer from it.
 */
export function createTerminalWindow(
    host: HTMLElement,
    editor: LineEditor,
    {
        canOpen,
        isAside,
        onRun,
        onReport,
        onToggle,
        onPoint,
    }: {
        canOpen: () => boolean;
        /** Whether something else is being typed into, such as a report. */
        isAside: () => boolean;
        onRun: (line: string) => void;
        onReport: () => void;
        onToggle: (open: boolean) => void;
        /** The pointer moved while nothing else hears of it, as commands go by where it is. */
        onPoint: (at: Vec2) => void;
    },
): TerminalWindow {
    const shade = create('', host);
    shade.id = 'terminal-shade';
    shade.dataset.ui = '';
    markAsTool(shade);
    shade.hidden = true;
    const panel = create('', host);
    panel.id = 'terminal';
    panel.dataset.ui = '';
    markAsPanel(panel);
    markAsTool(panel);
    panel.hidden = true;
    const title = create('title', panel, 'Terminal');
    const reminder = create('reminder', title);
    const output = create('output', panel);
    const prompt = create('prompt', panel);
    const field = document.createElement('input');
    markAsPrivate(field);
    field.type = 'text';
    field.spellcheck = false;
    field.setAttribute('aria-label', 'Command');
    field.placeholder = 'help lists the commands';
    prompt.append(field);
    const list = create('list', panel);
    list.hidden = true;
    const options = create('options', list);
    const usage = create('usage', list);

    let lines = loadOutput();
    const addLine = ({ text, style }: OutputLine) => create(`line ${style}`, output, text);
    const scrollDown = () => (output.scrollTop = output.scrollHeight);
    const save = () =>
        sessionStorage.setItem(OUTPUT_KEY, JSON.stringify(lines.slice(-MOST_STORED)));

    const describeExpected = ({ suggestions, expected }: Completion) =>
        suggestions.length === 0 && expected !== undefined ? expected : '';

    let drawn: Completion | undefined;
    const draw = () => {
        if (field.value !== editor.line) field.value = editor.line;
        if (field.selectionStart !== editor.cursor)
            field.setSelectionRange(editor.cursor, editor.cursor);
        const { completion, marked } = editor;
        list.hidden =
            !completion || (completion.suggestions.length === 0 && completion.usage === undefined);
        if (completion && completion !== drawn) {
            options.replaceChildren();
            completion.suggestions.forEach(({ value, of, note = '' }, index) => {
                const option = create('option', options);
                const shown = create('value', option);
                if (of !== undefined) create('of', shown, of);
                shown.append(value);
                create('note', option, note);
                // Before the field loses its focus.
                option.addEventListener('pointerdown', (event) => {
                    event.preventDefault();
                    editor.take(index);
                    draw();
                });
            });
            usage.textContent = [completion.usage, describeExpected(completion)]
                .filter(Boolean)
                .join('  ·  ');
            options.scrollTop = 0;
        }
        drawn = completion;
        [...options.children].forEach((option, index) => {
            const isMarked = index === marked;
            (option as HTMLElement).dataset.marked = `${isMarked}`;
            if (isMarked) option.scrollIntoView({ block: 'nearest' });
        });
    };

    let isShadeWanted = true;
    /** Where the pointer went while only the terminal heard of it. */
    let pointedAt: Vec2 | undefined;
    const updateShade = () => {
        shade.hidden = panel.hidden || !isShadeWanted;
        if (!shade.hidden || !pointedAt) return;
        // Everything else learns where it is now, so that a click without a move goes by that.
        const { x: clientX, y: clientY } = pointedAt;
        pointedAt = undefined;
        const under = document.elementFromPoint(clientX, clientY) ?? host;
        under.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, bubbles: true }));
    };
    for (const element of [shade, panel]) {
        element.addEventListener('pointermove', (event) => {
            if (shade.hidden) return;
            event.stopPropagation();
            pointedAt = { x: event.clientX, y: event.clientY };
            onPoint(pointedAt);
        });
        element.addEventListener('wheel', (event) => {
            if (!shade.hidden) event.stopPropagation();
        });
    }
    // The line being typed keeps the focus.
    shade.addEventListener('mousedown', (event) => event.preventDefault());

    let giveFocusBack = () => {};
    const toggle = () => {
        panel.hidden = !panel.hidden;
        updateShade();
        sessionStorage.setItem(OPEN_KEY, `${!panel.hidden}`);
        if (panel.hidden) giveFocusBack();
        else {
            giveFocusBack = borrowFocus(field);
            scrollDown();
            draw();
        }
        onToggle(!panel.hidden);
    };

    const clear = () => {
        lines = [];
        output.replaceChildren();
        save();
    };

    const onKey = (event: KeyboardEvent) => {
        const { code, key, ctrlKey, metaKey } = event;
        if (code === 'Escape') toggle();
        else if (EDITOR_KEYS.includes(key)) {
            const run = editor.press(key as EditorKey);
            draw();
            if (run !== undefined) onRun(run);
        } else if (ctrlKey && key === 'l') clear();
        else if (ctrlKey && key === 'c') {
            editor.type('', 0);
            draw();
        } else {
            // Shortcuts such as copying go to whatever is selected.
            if (!metaKey && !ctrlKey) field.focus();
            return;
        }
        event.preventDefault();
    };

    // Before anything else hears of it, wherever the focus is.
    window.addEventListener(
        'keydown',
        (event) => {
            if (isAside() || event.isComposing) return;
            if (isTerminalKey(event)) {
                if (panel.hidden && !canOpen()) return;
                event.preventDefault();
                event.stopImmediatePropagation();
                if (!event.repeat) toggle();
                return;
            }
            if (panel.hidden) return;
            if (event.code === REPORT.code) {
                event.stopImmediatePropagation();
                if (!event.repeat) onReport();
                return;
            }
            if (event.code === HITBOXES.code) return;
            event.stopImmediatePropagation();
            onKey(event);
        },
        { capture: true },
    );
    field.addEventListener('input', () => {
        editor.type(field.value, field.selectionStart ?? field.value.length);
        draw();
    });
    // The list goes by the word that the cursor is in.
    const followCursor = () => {
        const at = field.selectionStart ?? field.value.length;
        if (at === editor.cursor || field.selectionEnd !== at) return;
        editor.type(field.value, at);
        draw();
    };
    field.addEventListener('keyup', followCursor);
    field.addEventListener('pointerup', followCursor);
    // Several lines at once, such as what `tune --diff` prints, run one after the other.
    field.addEventListener('paste', (event) => {
        const pasted = event.clipboardData?.getData('text').split(/\r?\n/) ?? [];
        if (pasted.length < 2) return;
        event.preventDefault();
        for (const line of pasted) if (line.trim() !== '') onRun(line);
    });

    lines.forEach(addLine);
    if (sessionStorage.getItem(OPEN_KEY) === 'true') toggle();

    return {
        get isOpen() {
            return !panel.hidden;
        },
        get isShading() {
            return !shade.hidden;
        },
        setShading(isWanted) {
            isShadeWanted = isWanted;
            updateShade();
        },
        print(texts, style) {
            const added = texts.map((text) => ({ text, style }));
            lines = [...lines, ...added].slice(-MOST_LINES);
            added.forEach(addLine);
            while (output.childElementCount > MOST_LINES) output.firstElementChild?.remove();
            scrollDown();
            save();
        },
        clear,
        setReminder(text) {
            if (reminder.textContent !== text) reminder.textContent = text;
        },
        toggle,
    };
}
