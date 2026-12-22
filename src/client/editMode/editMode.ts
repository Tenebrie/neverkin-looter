import type { Vec2 } from '../../sim/world.ts';
import { HITBOXES, INVENTORY, isMac, REPORT } from '../bindings.ts';
import { create, markAsTool, TOOL_SELECTOR } from '../elements.ts';
import { createEditLog, describeEdit } from './editLog.ts';
import { openNoteBox } from './noteBox.ts';
import type { PageText } from './pageTexts.ts';
import { createPageTexts, findTextElement, measureText } from './pageTexts.ts';
import { describePath, describePlace, findShown, isInterface, isShown } from './pagePlaces.ts';
import { openTextField } from './textField.ts';
import { formatWording, hasWords } from './wording.ts';

export interface EditMode {
    readonly isOn: boolean;
    /** Whether a text or note is being written, so that every key goes there. */
    readonly isTyping: boolean;
    toggle(): void;
    /** Shows the edits, once the server is known to be one for development. Can be called again. */
    allow(): void;
    /** The edits as lines of text. */
    list(): string[];
    /** Takes the last change back, and says which that was. */
    undo(): string | undefined;
    /** Removes every edit, and returns how many there were. */
    clear(): number;
    /** Every edit for a report, with where it is on screen now, or where it was. */
    describe(): Record<string, unknown>[];
    /** Shows the pinned notes, also while edit mode is off, until the function it returns is called. */
    showNotes(): () => void;
}

/** In the tab, so that a reload, such as when code changes, doesn't end it. */
const ON_KEY = 'entailorment-edit-mode';
/** The keys that still reach the game's interface. The terminal takes its own before. */
const PASSED = ['Escape', REPORT.code, HITBOXES.code, ...INVENTORY.map(({ code }) => code)];
const STOPPED_KEYS = ['Tab', 'Enter', ' '];
/** How often it looks again at what is under a pointer that rests, in milliseconds. */
const LOOK_MS = 200;
/** How much of what an element says goes with a note. */
const MOST_SAID = 120;
/** From an element to the note above it, in pixels. */
const NOTE_GAP = 4;

interface Target {
    /** What a note would be pinned to. */
    element: HTMLElement;
    /** The text that a click would reword, if it has one. */
    text?: PageText;
}

/**
 * Lets the interface be reworded and annotated while the game runs. It works on the page as it is, so
 * panels don't know of it. Create it after the terminal, whose keys come first, and before the panels,
 * so that clicks and keys meant for it never reach them.
 */
export function createEditMode(
    host: HTMLElement,
    {
        isAside,
        onReport,
        onToggle,
    }: {
        /** Whether something else is being typed into, such as a report. */
        isAside: () => boolean;
        onReport: () => void;
        onToggle: (isOn: boolean) => void;
    },
): EditMode {
    const layer = create('', host);
    layer.id = 'edit-mode';
    layer.dataset.ui = '';
    markAsTool(layer);
    const notes = create('notes', layer);
    const light = create('lit', layer);
    light.hidden = true;
    // Apart from the rest, so that tooltips cover it.
    const reminder = create('', host);
    reminder.id = 'edit-reminder';
    markAsTool(reminder);
    reminder.hidden = true;
    const title = create('title', reminder, 'Edit mode');
    const count = create('count', title);
    const keys = create('keys', reminder);
    for (const [key, use] of [
        ['Click', 'rewrite a text'],
        ['Shift+click', 'pin a note'],
        [isMac ? 'Option+click' : 'Alt+click', 'click as usual'],
        ['Enter / Esc', 'keep / go back'],
        ['edit', 'in the terminal ends it'],
    ] as const) {
        create('key', keys, key);
        create('use', keys, use);
    }

    let isOn = false;
    let isAllowed = false;
    /** How many reports need the notes shown. */
    let showing = 0;
    let pointer: Vec2 = { x: -1, y: -1 };
    let isShift = false;
    let typing: { finish: (isKept: boolean) => void } | undefined;
    /** A tooltip kept open while something in it is edited, and until the pointer leaves it. */
    let held: HTMLElement | undefined;

    const log = createEditLog(localStorage, () => refresh());
    const texts = createPageTexts((key) => (isAllowed ? log.getText(key)?.to : undefined));

    const refresh = () => {
        texts.refresh(isAllowed && log.list().some(({ type }) => type === 'text'));
        const { length } = log.list();
        count.textContent = `${length} edit${length === 1 ? '' : 's'}`;
        drawNotes();
    };

    const release = () => {
        if (held) delete held.dataset.held;
        held = undefined;
    };
    /** Keeps the tooltip that something is in open, as an explanation of its keywords does. */
    const hold = (element: HTMLElement) => {
        const tooltip = element.closest<HTMLElement>('.tooltip');
        if (tooltip === held) return;
        release();
        if (!tooltip || tooltip.dataset.held !== undefined) return;
        held = tooltip;
        tooltip.dataset.held = '';
    };

    const isInside = ({ x, y }: Vec2, box: DOMRect) =>
        x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;

    /** What of the interface is at a point, also where clicks usually go through to the game. */
    const findTarget = (at: Vec2): Target | undefined => {
        document.documentElement.dataset.hitTest = '';
        const elements = document.elementsFromPoint(at.x, at.y);
        delete document.documentElement.dataset.hitTest;
        for (const found of elements) {
            if (found.closest(TOOL_SELECTOR)) return undefined;
            const element = findTextElement(found);
            if (!element || !isInterface(element)) continue;
            const text = texts.read(element);
            const { width, height } = element.getBoundingClientRect();
            const isScreen = width >= window.innerWidth && height >= window.innerHeight;
            // Something over the whole window is only there where it says something.
            if (isScreen && !(hasWords(text) && isInside(at, measureText(text)))) continue;
            return { element, ...(hasWords(text) && { text }) };
        }
        return undefined;
    };

    const putAt = (element: HTMLElement, { left, top, width, height }: DOMRect) => {
        element.style.left = `${left}px`;
        element.style.top = `${top}px`;
        element.style.width = `${width}px`;
        element.style.height = `${height}px`;
    };
    /** Lights up what a click would change. */
    const drawLight = () => {
        const target = isOn && !typing && !isAside() ? findTarget(pointer) : undefined;
        light.hidden = !target;
        if (!target) return;
        const isText = target.text !== undefined && !isShift;
        light.dataset.kind = isText ? 'text' : 'note';
        light.dataset.faint = `${!isText && !isShift}`;
        putAt(
            light,
            isText && target.text
                ? measureText(target.text)
                : target.element.getBoundingClientRect(),
        );
    };

    const pins = new Map<string, { frame: HTMLElement; tag: HTMLElement }>();
    const drawNotes = () => {
        const unused = new Set(pins.keys());
        const isVisible = isOn || showing > 0;
        for (const edit of isVisible ? log.list() : []) {
            const element = edit.type === 'note' ? findShown(edit.where) : undefined;
            if (edit.type !== 'note' || !element) continue;
            unused.delete(edit.id);
            let pin = pins.get(edit.id);
            if (!pin) {
                pin = { frame: create('frame', notes), tag: create('tag', notes) };
                pin.tag.addEventListener('click', () => {
                    const shown = findShown(edit.id);
                    if (shown && !typing) writeNote(shown);
                });
                pins.set(edit.id, pin);
            }
            const { frame, tag } = pin;
            if (tag.textContent !== edit.note) tag.textContent = edit.note;
            const box = element.getBoundingClientRect();
            putAt(frame, box);
            const { width, height } = tag.getBoundingClientRect();
            const above = box.top - height - NOTE_GAP;
            const left = Math.min(box.left, window.innerWidth - width - NOTE_GAP);
            tag.style.left = `${Math.max(NOTE_GAP, left)}px`;
            tag.style.top = `${above >= NOTE_GAP ? above : box.bottom + NOTE_GAP}px`;
        }
        for (const id of unused) {
            const { frame, tag } = pins.get(id) ?? {};
            frame?.remove();
            tag?.remove();
            pins.delete(id);
        }
    };

    /** Ends with `field` gone, and calls `onKeep` with what was typed unless it goes back. */
    const startTyping = <Typed>(
        element: HTMLElement,
        field: { read(): Typed; remove(): void },
        onKeep: (typed: Typed) => void,
    ) => {
        hold(element);
        typing = {
            finish(isKept) {
                const typed = field.read();
                typing = undefined;
                field.remove();
                if (isKept) onKeep(typed);
                drawLight();
            },
        };
        drawLight();
    };

    const writeNote = (element: HTMLElement) => {
        const place = describePlace(element);
        const { where } = place;
        const before = log.getNote(where)?.note ?? '';
        const box = openNoteBox(layer, before, element.getBoundingClientRect());
        startTyping(element, box, (note) => {
            if (note === before) return;
            if (note === '') return log.remove('note', where);
            const says = element.innerText.replace(/\s+/g, ' ').trim().slice(0, MOST_SAID);
            log.set({ type: 'note', id: where, note, ...(says && { says }), ...place });
        });
    };

    const rewrite = (text: PageText) => {
        const { element, key, runs, values } = text;
        const box = measureText(text);
        const field = openTextField(layer, text, texts.getPieces(text), box, pointer);
        startTyping(element, field, (to) => {
            const isSame = (words: readonly string[]) => words.join('{}') === to.join('{}');
            // Nothing at all would leave nothing to click on again.
            const isEmpty = values.length === 0 && to.join('').trim() === '';
            if (isEmpty || isSame(runs)) log.remove('text', key);
            else if (to.length === runs.length && !isSame(log.getText(key)?.to ?? runs))
                log.set({
                    ...{ type: 'text', id: key, from: runs, to, values },
                    ...describePlace(element, box),
                });
        });
    };

    const isTool = (target: EventTarget | null) =>
        target instanceof Element && target.closest(TOOL_SELECTOR) !== null;

    /** Whether the click under way began by ending what was being typed, which is all it does. */
    let wasTyping = false;
    const onPress = (event: MouseEvent) => {
        if (!isOn || isTool(event.target)) return;
        const { type, target, altKey, shiftKey, clientX: x, clientY: y } = event;
        const isUsual = altKey && !typing && !isAside();
        if (isUsual && target instanceof Element && isInterface(findTextElement(target) ?? target))
            return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (type === 'pointerdown') {
            wasTyping = typing !== undefined;
            typing?.finish(true);
        }
        if (type !== 'click' || wasTyping || altKey || isAside()) return;
        pointer = { x, y };
        const found = findTarget(pointer);
        if (found && shiftKey) writeNote(found.element);
        else if (found?.text) rewrite(found.text);
    };
    // Letting go of a button may reach the game, which would otherwise think that it is still held.
    const presses = ['pointerdown', 'mousedown', 'click', 'dblclick', 'auxclick'] as const;
    for (const type of [...presses, 'contextmenu'] as const)
        window.addEventListener(type, onPress, { capture: true });

    window.addEventListener(
        'pointermove',
        (event) => {
            if (!isOn) return;
            // The tooltips that follow the pointer stay where they are.
            if (typing) return event.stopImmediatePropagation();
            pointer = { x: event.clientX, y: event.clientY };
            isShift = event.shiftKey;
            if (held && !isInside(pointer, held.getBoundingClientRect())) release();
            drawLight();
        },
        { capture: true },
    );
    window.addEventListener(
        'wheel',
        (event) => {
            if (typing) event.stopImmediatePropagation();
        },
        { capture: true },
    );
    window.addEventListener(
        'keydown',
        (event) => {
            if (!isOn || isAside()) return;
            const { code, key, metaKey, ctrlKey } = event;
            if (typing) {
                event.stopImmediatePropagation();
                if (event.isComposing) return;
                if (key === 'Enter' || key === 'Escape') typing.finish(key === 'Enter');
                else if (code === REPORT.code) {
                    typing.finish(true);
                    onReport();
                } else return;
                event.preventDefault();
                return;
            }
            if (key === 'Shift') {
                isShift = true;
                drawLight();
            }
            // Shortcuts of the browser.
            if (metaKey || ctrlKey || PASSED.includes(code)) return;
            event.stopImmediatePropagation();
            if (STOPPED_KEYS.includes(key)) event.preventDefault();
        },
        { capture: true },
    );
    window.addEventListener(
        'keyup',
        ({ key }) => {
            if (!isOn || key !== 'Shift') return;
            isShift = false;
            drawLight();
        },
        { capture: true },
    );

    let isRunning = false;
    let lookedAt = 0;
    /** Only runs while there is something to show, so that it costs nothing otherwise. */
    const run = (time: number) => {
        isRunning = isOn || showing > 0;
        if (!isRunning) return;
        drawNotes();
        if (time - lookedAt >= LOOK_MS) {
            lookedAt = time;
            drawLight();
        }
        requestAnimationFrame(run);
    };
    const start = () => {
        drawNotes();
        if (isRunning) return;
        isRunning = true;
        requestAnimationFrame(run);
    };

    const toggle = () => {
        typing?.finish(true);
        isOn = !isOn;
        if (isOn) sessionStorage.setItem(ON_KEY, 'true');
        else sessionStorage.removeItem(ON_KEY);
        reminder.hidden = !isOn;
        release();
        drawLight();
        start();
        onToggle(isOn);
    };

    return {
        get isOn() {
            return isOn;
        },
        get isTyping() {
            return typing !== undefined;
        },
        toggle,
        allow() {
            if (isAllowed) return;
            isAllowed = true;
            refresh();
            if (sessionStorage.getItem(ON_KEY) === 'true') toggle();
        },
        list: () => log.list().map(describeEdit),
        undo() {
            const undone = log.undo();
            return undone && describeEdit(undone);
        },
        clear() {
            const { length } = log.list();
            log.clear();
            return length;
        },
        describe() {
            const edits = isAllowed ? log.list() : [];
            const shown = new Map<string, PageText[]>();
            if (edits.some(({ type }) => type === 'text'))
                for (const text of texts.list())
                    if (log.getText(text.key) && isShown(text.element))
                        shown.set(text.key, [...(shown.get(text.key) ?? []), text]);
            return edits.map((edit) => {
                if (edit.type === 'note') {
                    const { type, note, says, where, about, rect } = edit;
                    const element = findShown(where);
                    const now = element && describePlace(element);
                    const place = { where, about, rect, ...now, isOnScreen: now !== undefined };
                    return { type, note, ...(says !== undefined && { says }), ...place };
                }
                const { type, id, from, to, values, where, about, rect } = edit;
                // Where it was edited, if it is there now, or else wherever it is.
                const places = shown.get(id) ?? [];
                const text =
                    places.find(({ element }) => describePath(element) === where) ?? places[0];
                const now = text && describePlace(text.element, measureText(text));
                const [before, after] = [from, to].map((runs) =>
                    formatWording(runs, text?.values ?? values),
                );
                const place = { where, about, rect, ...now, isOnScreen: now !== undefined };
                return { type, from: before, to: after, ...place };
            });
        },
        showNotes() {
            if (!isAllowed) return () => {};
            showing++;
            start();
            return () => {
                showing--;
                drawNotes();
            };
        },
    };
}
