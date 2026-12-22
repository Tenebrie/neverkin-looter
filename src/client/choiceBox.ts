import type { EntityChoice } from '../sim/entities.ts';
import { INTERACT } from './bindings.ts';
import { create, markAsPanel } from './elements.ts';
import { isTyping } from './input.ts';

/** Which choice a key goes to, from the one marked. Undefined if it is for something else. */
export function moveChoice(code: string, marked: number, count: number): number | undefined {
    if (code === 'ArrowUp') return Math.max(0, marked - 1);
    if (code === 'ArrowDown') return Math.min(count - 1, marked + 1);
    return undefined;
}

/**
 * Asks which of several ways to use something, such as the level of a rift. A click or the number of
 * one picks it at once. The arrows mark another one, and the key that opened it, or Enter, picks what
 * is marked, so pressing that key twice takes the usual one, which is the last. Escape or walking
 * away closes it. The player can still move meanwhile.
 */
export function createChoiceBox(host: HTMLElement, onChoose: (value: number) => void) {
    const box = create('', host);
    box.id = 'choice';
    box.dataset.ui = '';
    markAsPanel(box);
    box.hidden = true;
    let choices: readonly EntityChoice[] = [];
    let marked = 0;
    let shown = '';

    const close = () => {
        box.hidden = true;
    };
    const pick = (index: number) => {
        const choice = choices[index];
        if (!choice) return;
        close();
        onChoose(choice.value);
    };
    const mark = (index: number) => {
        marked = index;
        [...box.children].forEach((button, at) => {
            (button as HTMLElement).dataset.current = `${at === marked}`;
        });
    };
    const draw = () => {
        box.replaceChildren();
        choices.forEach(({ label, note }, index) => {
            const button = document.createElement('button');
            const key = document.createElement('kbd');
            key.textContent = `${index + 1}`;
            button.append(key);
            create('label', button, label);
            create('note', button, note);
            button.addEventListener('pointerenter', () => mark(index));
            button.addEventListener('click', () => pick(index));
            box.append(button);
        });
        mark(choices.length - 1);
    };

    // Before anything else hears of it, so that no key here also uses a skill or opens the menu.
    window.addEventListener(
        'keydown',
        (event) => {
            if (box.hidden || event.repeat || isTyping(event)) return;
            if (event.metaKey || event.ctrlKey) return;
            const { code } = event;
            const moved = moveChoice(code, marked, choices.length);
            const number = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1];
            if (code === 'Escape') close();
            else if (moved !== undefined) mark(moved);
            else if (number !== undefined) pick(Number(number) - 1);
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
        /** Opens with what `show` was last given. */
        open(): void {
            if (choices.length === 0) return;
            mark(choices.length - 1);
            box.hidden = false;
        },
        /** What there is to choose from here, and closes if that is nothing. Cheap to call every frame. */
        show(now: readonly EntityChoice[]): void {
            if (now.length === 0 && !box.hidden) close();
            const state = JSON.stringify(now);
            if (state === shown) return;
            shown = state;
            choices = now;
            draw();
        },
    };
}
