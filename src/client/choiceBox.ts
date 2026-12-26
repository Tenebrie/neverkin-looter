import { INTERACT } from './bindings.ts';
import { create, markAsPanel } from './elements.ts';
import { createSurfacePainter } from './paint/surfacePainter.ts';
import type { EntityMenu, MenuAct, MenuEntry } from './entityMenu.ts';
import { createTierEntry } from './tierEntry.ts';
import { isTyping } from './input.ts';

/** Which choice a key goes to, from the one marked. Undefined if it is for something else. */
export function moveChoice(code: string, marked: number, count: number): number | undefined {
    if (code === 'ArrowUp') return Math.max(0, marked - 1);
    if (code === 'ArrowDown') return Math.min(count - 1, marked + 1);
    return undefined;
}

/** Of more entries than this, each is on one line. */
const MOST_SPACIOUS = 5;
/** The digits that pick entries, in their order. A tenth has the 0, which is next to the 9. */
const DIGITS = '1234567890';

/** Which choice a digit picks at once. Undefined for any other key. */
export function pickByDigit(code: string): number | undefined {
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
    return digit === undefined ? undefined : DIGITS.indexOf(digit);
}

/**
 * Shows what an entity asks, such as the level of a rift, or what someone in town says and offers. A
 * click or the number of an entry picks it at once. Small talk is above the others and has no numbers. The arrows mark another one, and the key that opened
 * it, or Enter, picks what is marked, so pressing that key twice takes the usual one. An entry with levels has
 * them side by side, for a click, or the arrows to the left and right. Escape or walking
 * away closes it. The player can still move meanwhile.
 */
export function createChoiceBox(
    host: HTMLElement,
    onChoose: (act: Extract<MenuAct, { type: 'use' | 'open' }>) => void,
) {
    const box = create('', host);
    box.id = 'choice';
    box.hidden = true;
    const panel = create('panel', box);
    Object.assign(panel.dataset, { paint: '', quick: '', ui: '', calm: '' });
    markAsPanel(panel);
    const painter = createSurfacePainter(box);
    const name = create('name', panel);
    const list = create('entries', panel);
    let menu: EntityMenu | undefined;
    /** From the top, with the small talk. */
    let shownEntries: {
        button: HTMLElement;
        /** What picking it does now, if it can be picked. */
        getAct: () => MenuAct | undefined;
        /** Goes to a higher or lower level, if it has any. */
        slide?: (by: number) => void;
    }[] = [];
    /** Which level was chosen of an entry that has some, by its label, while the box is open. */
    const levels = new Map<string, number>();
    let marked = 0;
    /** What was said last, in the world rather than here, so that the entries stay where they are. */
    let says: string | undefined;
    let shown = '';

    const close = () => {
        box.hidden = true;
        menu = undefined;
        shownEntries = [];
        says = undefined;
        shown = '';
        levels.clear();
    };
    const pick = (index: number) => {
        const act = shownEntries[index]?.getAct();
        if (!act) return;
        if (act.type === 'answer') {
            says = act.text;
            return;
        }
        close();
        if (act.type !== 'leave') onChoose(act);
    };
    const mark = (index: number) => {
        // The pointer may rest on what isn't open yet, and the key still takes the usual one.
        if (!shownEntries[index]?.getAct()) return;
        marked = index;
        shownEntries.forEach(({ button }, at) => {
            button.dataset.current = `${at === marked}`;
            // As bright as it gets, so that pointing at it changes nothing more.
            const swipe = button.querySelector<HTMLElement>('.swipe');
            if (swipe) swipe.dataset.strength = at === marked ? '1' : '0.25';
        });
    };
    const draw = ({ speaker, smallTalk = [], entries, usual }: EntityMenu) => {
        says = speaker?.says;
        // Too many to have their notes under them.
        box.toggleAttribute('data-long', smallTalk.length + entries.length > MOST_SPACIOUS);
        box.toggleAttribute(
            'data-tiers',
            entries.some((entry) => 'levels' in entry),
        );
        name.hidden = speaker === undefined;
        name.textContent = speaker?.name ?? '';
        list.replaceChildren();
        shownEntries = [];
        const append = (
            button: HTMLElement,
            doing: Omit<(typeof shownEntries)[number], 'button'>,
        ) => {
            const index = shownEntries.length;
            button.addEventListener('pointerenter', () => mark(index));
            button.addEventListener('click', () => pick(index));
            list.append(button);
            shownEntries.push({ button, ...doing });
        };
        const add = (entry: MenuEntry, digit = '') => {
            const { label, note, act } = entry;
            const button = document.createElement('button');
            const key = document.createElement('kbd');
            key.textContent = digit;
            // The button reaches further than its paint, up to the next one, so that none is missed.
            const swipe = create('swipe', button);
            swipe.dataset.spot = 'swipe';
            swipe.append(key);
            create('label', swipe, label);
            if (note !== undefined) create('note', swipe, note);
            append(button, { getAct: () => act });
        };
        for (const entry of smallTalk) add(entry);
        if (smallTalk.length > 0) create('divider', list);
        entries.forEach((entry, index) => {
            const digit = DIGITS[index] ?? '';
            if (!('levels' in entry)) {
                add(entry, digit);
                return;
            }
            const { button, ...doing } = createTierEntry(entry, digit, {
                chosen: levels.get(entry.label),
                onSlide: (level) => levels.set(entry.label, level),
            });
            append(button, doing);
        });
        mark(smallTalk.length + usual);
    };

    const fill = (now: EntityMenu) => {
        const state = JSON.stringify(now);
        if (state === shown) return;
        shown = state;
        menu = now;
        draw(now);
    };

    // Before anything else hears of it, so that no key here also uses a skill or opens the menu.
    window.addEventListener(
        'keydown',
        (event) => {
            if (box.hidden || event.repeat || isTyping(event)) return;
            if (event.metaKey || event.ctrlKey) return;
            const { code } = event;
            const moved = moveChoice(code, marked, shownEntries.length);
            const number = pickByDigit(code);
            if (code === 'Escape') close();
            else if (moved !== undefined) mark(moved);
            else if (code === 'ArrowLeft') shownEntries[marked]?.slide?.(-1);
            else if (code === 'ArrowRight') shownEntries[marked]?.slide?.(1);
            else if (number !== undefined) pick((menu?.smallTalk?.length ?? 0) + number);
            else if (code === INTERACT.code || code === 'Enter') pick(marked);
            else return;
            event.stopImmediatePropagation();
            event.preventDefault();
        },
        { capture: true },
    );

    return {
        get isOpen() {
            return !box.hidden;
        },
        /** What whoever asks is saying now. */
        get says() {
            return says;
        },
        /** Shows this from its beginning on that side of our character, or closes without anything. */
        open(now: EntityMenu | undefined, side: 'left' | 'right'): void {
            close();
            if (!now) return;
            panel.dataset.side = side;
            fill(now);
            box.hidden = false;
        },
        /** What it asks by now, if it is still open. Cheap to call every frame. */
        update(now: EntityMenu | undefined, time: number): void {
            if (!now) return close();
            fill(now);
            painter.paint(time);
        },
    };
}
