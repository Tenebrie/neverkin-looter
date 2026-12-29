import { DIFFICULTY, INTERACT } from './bindings.ts';
import type { ControlMemory } from './controlPanel.ts';
import { createChoicePanel, createControlPanel } from './controlPanel.ts';
import { create } from './elements.ts';
import { createSurfacePainter } from './paint/surfacePainter.ts';
import type { EntityMenu, MenuAct, MenuControls, MenuEntry, TalkMenu } from './entityMenu.ts';
import { listValues } from './entityMenu.ts';
import { isTyping } from './input.ts';

/** None of the entries, but the button of the controls. */
const BUTTON = -1;

/** Which choice a key goes to, from the one marked, `first` being the topmost. Undefined if it is for something else. */
export function moveChoice(
    code: string,
    marked: number,
    count: number,
    first = 0,
): number | undefined {
    if (code === 'ArrowUp') return Math.max(first, marked - 1);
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
 * Shows what an entity asks: what someone in town says and offers, or what there is to do with a thing, or both
 * side by side, with our character between them.
 *
 * Of what someone offers, a click or the number of an entry picks it at once. Small talk is above the others and
 * has no numbers. The arrows mark another one, and the key that opened it, or Enter, picks what is marked, so
 * pressing that key twice takes the usual one. A thing has one button instead, which that key always presses,
 * and Enter does unless something to say is marked. The arrows to the left and right and the numbers choose
 * what the button does, and a key of its own goes on to the next difficulty. Escape or
 * setting off closes it all.
 */
export function createChoiceBox(
    host: HTMLElement,
    onChoose: (act: Extract<MenuAct, { type: 'use' | 'open' }>) => void,
) {
    const box = create('', host);
    box.id = 'choice';
    box.hidden = true;
    const panel = createChoicePanel('talk', box);
    const painter = createSurfacePainter(box);
    const name = create('name', panel);
    /** What is said next to controls. Without them, it is in the world, and the entries stay where they are. */
    const words = create('words', panel);
    const list = create('entries', panel);
    /** From the top, with the small talk. */
    let shownEntries: { button: HTMLElement; act: MenuAct }[] = [];
    let smallTalkCount = 0;
    /** What there is to do with the thing that is used, if it is one. */
    let controls: ReturnType<typeof createControlPanel> | undefined;
    const memory: ControlMemory = {};
    let marked = 0;
    /** What was said last. */
    let says: string | undefined;
    /** What is shown of either, to notice when it changes. */
    let [shownTalk, shownControls] = ['', ''];
    /** What could be picked when it opened, see `listValues`. */
    let question = '';

    const close = () => {
        box.hidden = true;
        controls?.remove();
        controls = undefined;
        shownEntries = [];
        says = undefined;
        shownTalk = shownControls = '';
    };
    const say = (text: string) => {
        says = text;
        words.textContent = text;
    };
    const take = (act: MenuAct | undefined) => {
        if (!act) return;
        if (act.type === 'answer') {
            say(act.text);
            return;
        }
        close();
        if (act.type !== 'leave') onChoose(act);
    };
    const pick = (index: number) => take(shownEntries[index]?.act);
    const use = () => take(controls?.getAct());
    /** What the key that opened it does, which goes to the button of controls whatever is marked. */
    const pressAgain = () => {
        if (controls) use();
        else pick(marked);
    };
    const mark = (index: number) => {
        marked = index;
        shownEntries.forEach(({ button }, at) => {
            button.dataset.current = `${at === marked}`;
            // As bright as it gets, so that pointing at it changes nothing more.
            const swipe = button.querySelector<HTMLElement>('.swipe');
            if (swipe) swipe.dataset.strength = at === marked ? '1' : '0.25';
        });
    };
    list.addEventListener('pointerleave', () => {
        if (controls) mark(BUTTON);
    });
    const drawTalk = ({ speaker, smallTalk, entries }: TalkMenu) => {
        say(speaker.says);
        box.toggleAttribute('data-long', smallTalk.length + entries.length > MOST_SPACIOUS);
        name.textContent = speaker.name;
        list.replaceChildren();
        shownEntries = [];
        smallTalkCount = smallTalk.length;
        const add = ({ label, act }: MenuEntry, digit = '') => {
            const index = shownEntries.length;
            const button = document.createElement('button');
            // The button reaches further than its paint, up to the next one, so that none is missed.
            const swipe = create('swipe', button);
            swipe.dataset.spot = 'swipe';
            // The numbers are for the controls, if there are any.
            if (!controls) {
                const key = document.createElement('kbd');
                key.textContent = digit;
                swipe.append(key);
            }
            create('label', swipe, label);
            button.addEventListener('pointerenter', () => mark(index));
            button.addEventListener('click', () => pick(index));
            list.append(button);
            shownEntries.push({ button, act });
        };
        for (const entry of smallTalk) add(entry);
        if (smallTalk.length > 0) create('divider', list);
        entries.forEach((entry, index) => add(entry, DIGITS[index]));
        mark(controls ? BUTTON : smallTalkCount);
    };
    const drawControls = (now: MenuControls) => {
        controls ??= createControlPanel(box, { memory, onUse: use, onChoose: () => mark(BUTTON) });
        controls.show(now);
    };

    const fill = (now: EntityMenu) => {
        const talk = now.type === 'talk' ? now.talk : now.minder;
        if (now.type === 'controls') {
            const state = JSON.stringify(now.controls);
            if (state !== shownControls) drawControls(now.controls);
            shownControls = state;
        }
        box.toggleAttribute('data-controls', now.type === 'controls');
        words.hidden = now.type === 'talk';
        panel.hidden = !talk;
        const state = JSON.stringify(talk ?? '');
        if (talk && state !== shownTalk) drawTalk(talk);
        shownTalk = state;
    };

    // Before anything else hears of it, so that no key here also uses a skill or opens the menu.
    window.addEventListener(
        'keydown',
        (event) => {
            if (box.hidden || event.repeat || isTyping(event)) return;
            if (event.metaKey || event.ctrlKey) return;
            const { code } = event;
            const first = controls ? BUTTON : 0;
            const moved = moveChoice(code, marked, shownEntries.length, first);
            const number = pickByDigit(code);
            if (code === 'Escape') close();
            else if (moved !== undefined) mark(moved);
            else if (code === 'ArrowLeft') controls?.slide(-1);
            else if (code === 'ArrowRight') controls?.slide(1);
            else if (code === DIFFICULTY.code && controls) controls.switchDifficulty();
            else if (number !== undefined && controls) controls.goToTier(number);
            else if (number !== undefined) pick(smallTalkCount + number);
            else if (code === INTERACT.code) pressAgain();
            else if (code === 'Enter')
                if (marked === BUTTON) use();
                else pick(marked);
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
        /** For a press of the key that opened it which came before it was there. Later ones it hears itself. */
        pressAgain,
        /** What whoever asks is saying now, to be shown above them. */
        get says() {
            return controls ? undefined : says;
        },
        /**
         * Shows this from its beginning, or closes without anything. Someone who only talks is on that side of our
         * character. Controls are on the left, and who minds them on the right.
         */
        open(now: EntityMenu | undefined, side: 'left' | 'right'): void {
            close();
            if (!now) return;
            panel.dataset.side = now.type === 'talk' ? side : 'right';
            question = listValues(now).join();
            fill(now);
            box.hidden = false;
        },
        close,
        /** What it asks by now, if it is still open. Cheap to call every frame. */
        update(now: EntityMenu | undefined, time: number): void {
            // A friend may have opened or closed the rift. The next press is still meant for what it was before.
            if (!now || listValues(now).join() !== question) return close();
            fill(now);
            painter.paint(time);
        },
    };
}
