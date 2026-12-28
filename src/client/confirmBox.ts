import type { Vec2 } from '../sim/world.ts';
import { create, markAsPanel } from './elements.ts';
import { isTyping } from './input.ts';
import type { ShownRarity } from './shownRarity.ts';
import { createSurfacePainter } from './paint/surfacePainter.ts';

/** What to ask before doing something that can't be undone. */
export interface Question {
    /** What it is about, in the colour of its rarity. */
    about: { name: string; rarity: ShownRarity; isUnique: boolean };
    text: string;
    yes: string;
    no: string;
    /** Whether it can still be done. Once it can't, the box closes. */
    isPossible(): boolean;
}

/** How far the box stays from the edges of the window, in pixels. */
const MARGIN = 24;

/**
 * Asks once more, close to the pointer. Everything else waits for the answer: a click beside it, Escape and
 * walking away all mean no. Create it before whatever it asks for, so that it hears of Escape first.
 */
export function createConfirmBox(host: HTMLElement) {
    const overlay = create('', host);
    overlay.id = 'confirm';
    overlay.dataset.ui = '';
    overlay.hidden = true;
    markAsPanel(overlay);
    const panel = create('panel', overlay);
    Object.assign(panel.dataset, { paint: '', quick: '', calm: '' });
    const painter = createSurfacePainter(overlay);
    const title = create('title', panel);
    const text = create('text', panel);
    const answers = create('answers', panel);
    let onYes: (() => void) | undefined;
    let isPossible = () => true;

    const close = () => {
        overlay.hidden = true;
        onYes = undefined;
    };
    const agree = () => {
        const go = onYes;
        close();
        go?.();
    };
    const addAnswer = (strength: string, act: () => void) => {
        const button = document.createElement('button');
        Object.assign(button.dataset, { spot: 'swipe', strength });
        button.addEventListener('click', act);
        answers.append(button);
        return button;
    };
    const [yes, no] = [addAnswer('0.7', agree), addAnswer('0.2', close)];
    overlay.addEventListener('pointerdown', (event) => {
        if (event.target === overlay) close();
    });
    window.addEventListener(
        'keydown',
        (event) => {
            if (overlay.hidden || isTyping(event)) return;
            if (event.code === 'Escape') close();
            else if (event.code === 'Enter' && !event.repeat) agree();
            else return;
            event.stopImmediatePropagation();
            event.preventDefault();
        },
        { capture: true },
    );
    return {
        get isOpen() {
            return !overlay.hidden;
        },
        close,
        ask(question: Question, at: Vec2, act: () => void): void {
            const { name, rarity, isUnique } = question.about;
            title.textContent = name;
            title.dataset.rarity = rarity;
            title.toggleAttribute('data-unique', isUnique);
            text.textContent = question.text;
            yes.textContent = question.yes;
            no.textContent = question.no;
            onYes = act;
            isPossible = () => question.isPossible();
            overlay.hidden = false;
            const { width, height } = panel.getBoundingClientRect();
            const fit = (wanted: number, size: number, room: number) =>
                `${Math.max(MARGIN, Math.min(room - size - MARGIN, wanted - size / 2))}px`;
            panel.style.left = fit(at.x, width, window.innerWidth);
            panel.style.top = fit(at.y, height, window.innerHeight);
        },
        /** Call every frame. */
        paint(time: number): void {
            if (overlay.hidden) return;
            if (isPossible()) painter.paint(time);
            else close();
        },
    };
}
