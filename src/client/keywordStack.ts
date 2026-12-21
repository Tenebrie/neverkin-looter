import type { Content } from '../sim/content.ts';
import { create, createIcon, css } from './elements.ts';
import { isTyping } from './input.ts';
import type { Keyword } from './keywords.ts';
import { appendKeywordText, getKeyword, getKeywords } from './keywords.ts';

/** Between an explanation and what it stands beside, in pixels. */
const GAP = 8;
/** From the edges of the window, in pixels. */
const MARGIN = 8;

/** Its name, with its icon if it has one, and what it means, with the keywords in that marked. */
function fillExplanation(level: HTMLElement, keyword: Keyword, content: Content): void {
    const name = create('name', level);
    if (keyword.color !== undefined) level.style.setProperty('--main', css(keyword.color));
    if (keyword.icon !== undefined) {
        const icon = createIcon(keyword.icon);
        icon.classList.add('inline-icon');
        name.append(icon);
    }
    name.append(keyword.name);
    const description = create('description', level);
    appendKeywordText(description, keyword.description, getKeywords(content), {
        except: keyword.name,
    });
}

/**
 * Explanations of keywords, as in Paradox games. Clicking a marked word in a tooltip, or anywhere
 * else marked as `data-keywords`, opens what it means beside it, and keeps that tooltip open. A
 * keyword in an explanation opens the next beside that one. They stay until a click elsewhere, on
 * the faint screen behind them, which closes them all. A click on an explanation closes those opened
 * after it, and Escape closes the last one. Clicking never does anything in the game meanwhile.
 *
 * Create it before other panels, so that Escape closes it before it closes them.
 */
export function createKeywordStack(host: HTMLElement, content: Content): void {
    const stack = create('', host);
    stack.id = 'keyword-stack';
    stack.dataset.ui = '';
    /** Behind the explanations, over everything else, so that a click there only closes them. */
    const screen = create('screen', stack);
    screen.hidden = true;
    const levels: HTMLElement[] = [];
    /** What the first explanation was opened from, kept open while the stack is. */
    let origin: HTMLElement | undefined;

    /** Closes the explanations from this depth on, and lets go of their origin once all are gone. */
    const closeFrom = (depth: number) => {
        for (const level of levels.splice(depth)) level.remove();
        if (levels.length > 0) return;
        screen.hidden = true;
        if (origin) delete origin.dataset.held;
        origin = undefined;
    };
    const close = () => closeFrom(0);

    /** Beside what it explains, and level with the word, as far as the window allows. */
    const place = (level: HTMLElement, beside: DOMRect, word: DOMRect) => {
        const { width, height } = level.getBoundingClientRect();
        const right = beside.right + GAP;
        const left =
            right + width <= window.innerWidth - MARGIN ? right : beside.left - GAP - width;
        const middle = (word.top + word.bottom) / 2;
        const top = Math.min(middle - height / 2, window.innerHeight - height - MARGIN);
        level.style.left = `${Math.max(MARGIN, left)}px`;
        level.style.top = `${Math.max(MARGIN, top)}px`;
    };

    const open = (word: HTMLElement) => {
        const keyword = getKeyword(getKeywords(content), word.dataset.keyword ?? '');
        if (!keyword) return;
        const depth = levels.findIndex((level) => level.contains(word));
        if (depth < 0) {
            close();
            origin = word.closest<HTMLElement>('[data-keywords]') ?? word;
            origin.dataset.held = '';
        }
        // A keyword in an earlier explanation replaces those opened after it.
        for (const level of levels.splice(depth + 1)) level.remove();
        const beside = depth < 0 ? origin : levels[depth];
        const level = create('tooltip explanation', stack);
        level.setAttribute('role', 'tooltip');
        level.dataset.keywords = '';
        level.dataset.explains = keyword.name;
        fillExplanation(level, keyword, content);
        levels.push(level);
        screen.hidden = false;
        place(level, (beside ?? word).getBoundingClientRect(), word.getBoundingClientRect());
    };

    const isKeyword = (target: EventTarget | null): target is Element =>
        target instanceof Element && target.closest('[data-keyword]') !== null;

    // Before anything else hears of it, so that no click on a keyword attacks or picks up.
    window.addEventListener(
        'pointerdown',
        (event) => {
            if (isKeyword(event.target)) event.stopPropagation();
        },
        { capture: true },
    );
    window.addEventListener(
        'click',
        (event) => {
            if (!isKeyword(event.target)) return;
            event.stopPropagation();
            event.preventDefault();
            const word = event.target.closest<HTMLElement>('[data-keyword]');
            if (word) open(word);
        },
        { capture: true },
    );
    // The tooltip they came from is under the screen, but its keywords still open explanations.
    screen.addEventListener('click', ({ clientX, clientY }) => {
        const under = document
            .elementsFromPoint(clientX, clientY)
            .find((element) => !stack.contains(element));
        const word = under?.closest<HTMLElement>('[data-keyword]');
        if (word && origin?.contains(word)) open(word);
        else close();
    });
    stack.addEventListener('click', ({ target }) => {
        if (isKeyword(target) || !(target instanceof Node)) return;
        const depth = levels.findIndex((level) => level.contains(target));
        if (depth >= 0) closeFrom(depth + 1);
    });
    window.addEventListener(
        'keydown',
        (event) => {
            // Escape while typing, such as in the report box, is for that box.
            if (event.code !== 'Escape' || levels.length === 0 || isTyping(event)) return;
            closeFrom(levels.length - 1);
            event.stopImmediatePropagation();
            event.preventDefault();
        },
        { capture: true },
    );
    // What they explain may go away, such as a buff that ends.
    window.addEventListener('pointermove', () => {
        if (levels.length > 0 && !origin?.isConnected) close();
    });
}
