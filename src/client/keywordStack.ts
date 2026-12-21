import type { Content } from '../sim/content.ts';
import { create, createIcon, css } from './elements.ts';
import type { Keyword } from './keywords.ts';
import { appendKeywordText, getKeyword, getKeywords } from './keywords.ts';

/** Between an explanation and what it stands beside, in pixels. */
const GAP = 8;
/** How far the pointer may stray from the stack, and from where it was opened, in pixels. */
const SLACK = 48;
/** From the edges of the window, in pixels. */
const MARGIN = 8;

const getDistance = (rect: DOMRect, x: number, y: number) =>
    Math.hypot(
        Math.max(rect.left - x, 0, x - rect.right),
        Math.max(rect.top - y, 0, y - rect.bottom),
    );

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
 * keyword in an explanation opens the next beside that one. Escape, a click elsewhere or moving
 * away closes them all. Clicking a keyword never does anything in the game.
 *
 * Create it before other panels, so that Escape closes it before it closes them.
 */
export function createKeywordStack(host: HTMLElement, content: Content): void {
    const stack = create('', host);
    stack.id = 'keyword-stack';
    stack.dataset.ui = '';
    let levels: HTMLElement[] = [];
    /** What the first explanation was opened from, kept open while the stack is. */
    let origin: HTMLElement | undefined;

    const close = () => {
        for (const level of levels) level.remove();
        levels = [];
        if (origin) delete origin.dataset.held;
        origin = undefined;
    };

    const place = (level: HTMLElement, beside: DOMRect, word: DOMRect) => {
        const { width, height } = level.getBoundingClientRect();
        const right = beside.right + GAP;
        const left =
            right + width <= window.innerWidth - MARGIN ? right : beside.left - GAP - width;
        const top = Math.min(word.top - GAP, window.innerHeight - height - MARGIN);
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
        place(level, (beside ?? word).getBoundingClientRect(), word.getBoundingClientRect());
    };

    const isKeyword = (target: EventTarget | null): target is Element =>
        target instanceof Element && target.closest('[data-keyword]') !== null;

    // Before anything else hears of it, so that no click on a keyword attacks or picks up.
    window.addEventListener(
        'pointerdown',
        (event) => {
            if (isKeyword(event.target)) event.stopPropagation();
            else if (
                levels.length > 0 &&
                !(event.target instanceof Node && stack.contains(event.target))
            )
                close();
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
    window.addEventListener(
        'keydown',
        (event) => {
            if (event.code !== 'Escape' || levels.length === 0) return;
            close();
            event.stopImmediatePropagation();
            event.preventDefault();
        },
        { capture: true },
    );
    window.addEventListener('pointermove', ({ clientX, clientY }) => {
        if (levels.length === 0) return;
        if (!origin?.isConnected) return close();
        const near = [origin, ...levels].some(
            (element) => getDistance(element.getBoundingClientRect(), clientX, clientY) <= SLACK,
        );
        if (!near) close();
    });
}
