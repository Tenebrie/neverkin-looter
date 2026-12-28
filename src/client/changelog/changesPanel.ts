import changelogFile from '../../../CHANGELOG.md?raw';
import { borrowFocus, create, markAsPanel, markAsTool, markAsValue } from '../elements.ts';
import { isTyping } from '../input.ts';
import { createSurfacePainter } from '../paint/surfacePainter.ts';
import type { Change, ChangeVersion } from './changelog.ts';
import { listChanges, parseChangelog, splitLooks } from './changelog.ts';
import { createMarkingGesture } from './markingGesture.ts';
import type { ReadingMarks } from './readingMarks.ts';
import { createReadingMarks } from './readingMarks.ts';

/** How bright the paint under what is unread is. */
const UNREAD = '0.3';

/** Such as `Monday`, and then `28 December`. */
const nameDay = (day: string): string[] =>
    [{ weekday: 'long' } as const, { day: 'numeric', month: 'long' } as const].map((parts) =>
        new Date(day).toLocaleDateString('en-GB', { ...parts, timeZone: 'UTC' }),
    );

const TAGS = { name: 'strong', code: 'code' } as const;

function addText(parent: HTMLElement, text: string): void {
    for (const { text: part, look } of splitLooks(text)) {
        if (look === 'plain') {
            parent.append(part);
            continue;
        }
        const marked = document.createElement(TAGS[look]);
        marked.textContent = part;
        parent.append(marked);
    }
}

function addButton(parent: HTMLElement, className: string, onClick: () => void) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.addEventListener('click', onClick);
    parent.append(button);
    return button;
}

export interface ChangesPanel {
    readonly isOpen: boolean;
    /** Opens it, which marks nothing, and returns how many changes are unread. */
    open(): number;
    /** Call every frame, also while the game is paused. */
    paint(time: number): void;
}

/**
 * What changed in the game, as `CHANGELOG.md` says it, with what the player hasn't read yet painted under. A click
 * marks a line as read or unread, and dragging or Shift+click many of them. `onToggle` hears of it opening and
 * closing, as the game waits meanwhile.
 *
 * Create it before the menu, so that Escape closes it first.
 */
export function createChangesPanel(host: HTMLElement, onToggle: () => void): ChangesPanel {
    const overlay = create('', host);
    overlay.id = 'changes';
    // All of the window, so that nothing behind it is clicked while reading.
    overlay.dataset.ui = '';
    overlay.hidden = true;
    markAsPanel(overlay);
    markAsTool(overlay);
    const panel = create('panel', overlay);
    Object.assign(panel.dataset, { paint: '', quick: '', calm: '' });
    const painter = createSurfacePainter(overlay);
    const header = create('header', panel);
    create('title', header, 'What changed');
    const count = create('count', header);
    markAsValue(count);
    const filter = addButton(header, 'filter', () => {
        isFiltered = !isFiltered;
        startFilter();
        list.scrollTop = 0;
    });
    filter.textContent = 'Unread only';
    const closing = addButton(header, 'close', () => close());
    closing.textContent = 'Close';
    for (const button of [filter, closing])
        Object.assign(button.dataset, { spot: 'swipe', strength: '0.15' });
    const list = create('list', panel);
    list.dataset.scrolls = '';
    // For the keys that scroll.
    list.tabIndex = -1;
    const nothing = create('nothing', panel, 'You have read it all. The rifts are that way.');
    create('hint', panel, 'Click a line to mark it. Drag or Shift+click to mark many.');

    let versions: readonly ChangeVersion[] | undefined;
    let marks: ReadingMarks = { isRead: () => false, mark: () => {} };
    let isFiltered = false;
    /** What had been read when the filter was switched on. What is marked since then stays, so that it can be undone. */
    let left: ReadonlySet<string> = new Set();

    const lines = new Map<string, HTMLElement>();
    /** What to bring up to date once something is marked, from the smallest part to the largest. */
    const updates: (() => void)[] = [];

    const isShown = (text: string) => !(isFiltered && left.has(text) && marks.isRead(text));
    const gesture = createMarkingGesture({
        // Ask anew each time, as they are other ones once it is opened again.
        marks: { isRead: (text) => marks.isRead(text), mark: (...all) => marks.mark(...all) },
        listShown: () => [...lines.keys()].filter(isShown),
    });
    /** Whether it looks read, also while the pointer is still on its way. */
    const looksRead = (text: string) => {
        const { pending } = gesture;
        return pending?.texts.has(text) ? pending.isRead : marks.isRead(text);
    };
    const update = () => {
        for (const run of updates) run();
    };

    /** Hides a part if nothing in it is shown. */
    const hideIfEmpty = (part: HTMLElement, changes: readonly Change[]) =>
        updates.push(() => (part.hidden = !changes.some(({ text }) => isShown(text))));

    /** Marks all of a version at once, or takes it back if all of it is read. */
    const addMarkAll = (parent: HTMLElement, changes: readonly Change[]) => {
        const texts = changes.map(({ text }) => text);
        const button = addButton(parent, 'mark', () => {
            marks.mark(texts, !texts.every((text) => marks.isRead(text)));
            update();
        });
        updates.push(() => {
            const isDone = texts.every(looksRead);
            button.textContent = isDone ? 'Mark all as unread' : 'Mark all as read';
            button.toggleAttribute('data-done', isDone);
        });
    };

    const addChange = (parent: HTMLElement, { text, tries }: Change) => {
        const line = create('change', parent);
        line.setAttribute('role', 'checkbox');
        line.dataset.change = text;
        addText(create('text', line), text);
        if (tries !== undefined) {
            const hint = create('try', line);
            create('label', hint, 'Try');
            addText(create('text', hint), tries);
        }
        lines.set(text, line);
        return line;
    };
    const addGroup = (parent: HTMLElement, name: string, changes: readonly Change[]) => {
        const group = create('group', parent);
        create('name', group, name);
        hideIfEmpty(group, changes);
        const its = create('changes', group);
        const rows = changes.map((change) => ({ ...change, line: addChange(its, change) }));
        let painted = '';
        updates.push(() => {
            for (const { text, line } of rows) {
                line.hidden = !isShown(text);
                line.setAttribute('aria-checked', `${looksRead(text)}`);
            }
            const states = rows.map(({ text }) => (looksRead(text) ? 'r' : 'u')).join('');
            if (states === painted) return;
            painted = states;
            // One stroke under all unread lines in a row, as there may be more of them than strokes.
            for (const stroke of its.querySelectorAll('.stroke')) stroke.remove();
            rows.forEach(({ line }, index) => (line.style.gridRow = `${index + 1}`));
            for (const { 0: run, index } of states.matchAll(/u+/g)) {
                const stroke = create('stroke', its);
                stroke.style.gridRow = `${index + 1} / span ${run.length}`;
                Object.assign(stroke.dataset, { spot: 'swipe', strength: UNREAD });
            }
        });
    };
    const addVersion = (version: ChangeVersion) => {
        const { name, parts } = version;
        const element = create('version', list);
        element.dataset.version = name;
        const head = create('head', element);
        create('name', head, name);
        const all = listChanges([version]);
        hideIfEmpty(element, all);
        // Older ones count as read from the start.
        if (version === versions?.[0]) addMarkAll(head, all);
        create('line', element).dataset.spot = 'rule';
        for (const part of parts) {
            const { day, groups } = part;
            const its = create('part', element);
            if (day !== undefined) {
                const about = create('day', its);
                for (const line of nameDay(day)) create('name', about, line);
                hideIfEmpty(its, listChanges([{ name, parts: [part] }]));
            }
            const column = create('groups', its);
            for (const group of groups) addGroup(column, group.name, group.changes);
        }
    };
    updates.push(() => {
        const texts = [...lines.keys()];
        const unread = texts.filter((text) => !looksRead(text)).length;
        count.textContent = unread === 0 ? 'Nothing unread' : `${unread} unread`;
        filter.setAttribute('aria-pressed', `${isFiltered}`);
        filter.toggleAttribute('data-held', isFiltered);
        nothing.hidden = texts.some(isShown);
    });
    /** Leaves out what is read by now, if only the rest is wanted. */
    const startFilter = () => {
        left = new Set([...lines.keys()].filter((text) => marks.isRead(text)));
        update();
    };

    /** Where the pointer was last while marking, as lines also move under it by scrolling. */
    let pointerY = 0;
    const findLine = (target: Element | null) =>
        target?.closest<HTMLElement>('#changes .change')?.dataset.change;
    const follow = () => {
        if (!gesture.isGoing) return;
        // Only up and down counts, so that the pointer may leave the column.
        const { left: from, width } = list.getBoundingClientRect();
        const text = findLine(document.elementFromPoint(from + width * 0.6, pointerY));
        if (text !== undefined) gesture.moveTo(text);
        update();
    };
    list.addEventListener('pointerdown', (event) => {
        const text = findLine(event.target as Element);
        if (event.button !== 0 || text === undefined) return;
        pointerY = event.clientY;
        gesture.press(text, event.shiftKey);
        update();
    });
    list.addEventListener('scroll', follow);
    window.addEventListener('pointermove', ({ clientY }) => {
        pointerY = clientY;
        follow();
    });
    window.addEventListener('pointerup', (event) => {
        if (event.button !== 0 || !gesture.isGoing) return;
        gesture.release();
        update();
    });
    const cancel = () => {
        if (!gesture.isGoing) return;
        gesture.cancel();
        update();
    };
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    // The list keeps the focus, for the keys that scroll it.
    panel.addEventListener('mousedown', (event) => event.preventDefault());

    let giveFocusBack = () => {};
    let scrolled = 0;
    const close = () => {
        cancel();
        scrolled = list.scrollTop;
        overlay.hidden = true;
        giveFocusBack();
        onToggle();
    };
    window.addEventListener(
        'keydown',
        (event) => {
            if (overlay.hidden || event.code !== 'Escape' || isTyping(event)) return;
            event.stopImmediatePropagation();
            if (gesture.isGoing) cancel();
            else if (!event.repeat) close();
        },
        { capture: true },
    );

    return {
        get isOpen() {
            return !overlay.hidden;
        },
        open() {
            if (!versions) {
                versions = parseChangelog(changelogFile);
                versions.forEach(addVersion);
            }
            // Anew each time, as another tab may have marked something.
            marks = createReadingMarks(localStorage, versions);
            startFilter();
            if (overlay.hidden) {
                overlay.hidden = false;
                giveFocusBack = borrowFocus(list);
                list.scrollTop = scrolled;
                onToggle();
            }
            return [...lines.keys()].filter((text) => !marks.isRead(text)).length;
        },
        paint(time) {
            if (!overlay.hidden) painter.paint(time);
        },
    };
}
