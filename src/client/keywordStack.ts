import type { Content } from '../sim/content.ts';
import { create, createIcon, css, markAsPanel } from './elements.ts';
import { isTyping } from './input.ts';
import type { Keyword } from './keywords.ts';
import { appendKeywordText, getKeyword, getKeywords } from './keywords.ts';

/** Between an explanation and what it stands beside, in pixels. */
const GAP = 8;
/** From the edges of the window, in pixels. */
const MARGIN = 8;

/**
 * Its name, with its icon if it has one, and what it means, with the keywords in that marked. `detail`
 * is what `createKeywordTile` knows about whatever it is on, which goes between them.
 */
function fillExplanation(
    level: HTMLElement,
    keyword: Keyword,
    content: Content,
    detail: string | undefined,
): void {
    const name = create('name', level);
    if (keyword.color !== undefined) level.style.setProperty('--main', css(keyword.color));
    if (keyword.icon !== undefined) {
        const icon = createIcon(keyword.icon);
        icon.classList.add('inline-icon');
        name.append(icon);
    }
    name.append(keyword.name);
    if (detail !== undefined)
        appendKeywordText(create('detail', level), detail, getKeywords(content), {
            except: keyword.name,
            boldNumbers: true,
        });
    const description = create('description', level);
    appendKeywordText(description, keyword.description, getKeywords(content), {
        except: keyword.name,
    });
}

/**
 * Explanations of keywords, as in Paradox games. Clicking a marked word in a tooltip, or anywhere
 * else marked as `data-keywords`, opens what it means beside it, and keeps that tooltip open. A
 * keyword in an explanation opens the next beside that one. Each lays a faint screen over everything
 * behind it, also the explanations before it, so that the stack darkens a little with each. They stay
 * until a click elsewhere, which lands on the last one's screen and closes only that one, as Escape
 * does. Keywords under the screens can still be clicked. Clicking never does anything in the game
 * meanwhile. A keyword that is an icon, see `createKeywordTile`, also shows its explanation while the
 * pointer is on it, without a screen, and gone as soon as the pointer is.
 *
 * Create it before other panels, so that Escape closes it before it closes them. `getContent` is asked
 * each time, as the item workshop's changes while it is open.
 */
export function createKeywordStack(host: HTMLElement, getContent: () => Content): void {
    const stack = create('', host);
    stack.id = 'keyword-stack';
    stack.dataset.ui = '';
    const levels: HTMLElement[] = [];
    /**
     * Behind each explanation, over everything before it, so that a click there only closes it. By
     * the same index as `levels`.
     */
    const screens: HTMLElement[] = [];
    /** What the first explanation was opened from, kept open while the stack is. */
    let origin: HTMLElement | undefined;

    /**
     * A tooltip that they came from stays until a press elsewhere, until the next key, such as one that
     * walks on or opens a panel, or until the pointer has been on it again and leaves. The click that
     * closed them was elsewhere, and would have closed it as well.
     */
    const letGo = (tooltip: HTMLElement) => {
        const away = new AbortController();
        const { signal } = away;
        const release = () => {
            away.abort();
            if (origin !== tooltip) delete tooltip.dataset.held;
        };
        if (!tooltip.checkVisibility()) {
            release();
            return;
        }
        tooltip.addEventListener('pointerleave', release, { signal });
        window.addEventListener(
            'pointerdown',
            ({ target }) => {
                if (!(target instanceof Node && tooltip.contains(target))) release();
            },
            { signal, capture: true },
        );
        window.addEventListener(
            'keydown',
            ({ key }) => {
                // These only change what tooltips say, or pin them.
                if (!['Alt', 'Control', 'Meta', 'Shift'].includes(key)) release();
            },
            { signal, capture: true },
        );
    };

    /** Closes the explanations from this depth on, and lets go of their origin once all are gone. */
    const closeFrom = (depth: number) => {
        for (const element of [...levels.splice(depth), ...screens.splice(depth)]) element.remove();
        if (levels.length > 0) return;
        if (origin) letGo(origin);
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

    const createLevel = (word: HTMLElement, keyword: Keyword, beside: DOMRect): HTMLElement => {
        const level = create('tooltip explanation', stack);
        markAsPanel(level);
        level.setAttribute('role', 'tooltip');
        level.dataset.explains = keyword.name;
        fillExplanation(level, keyword, getContent(), word.dataset.detail);
        place(level, beside, word.getBoundingClientRect());
        return level;
    };

    let pointer = { x: 0, y: 0 };
    window.addEventListener(
        'pointermove',
        ({ clientX, clientY }) => (pointer = { x: clientX, y: clientY }),
        { capture: true },
    );
    const findPeekable = (target: EventTarget | null) =>
        target instanceof Element
            ? (target.closest<HTMLElement>('[data-peek]') ?? undefined)
            : undefined;
    /**
     * What the pointer rested on as Escape closed an explanation. It would explain itself at once, as browsers tell of whatever
     * comes to lie under a pointer, and Escape would seem to do nothing. So it waits until the pointer has left it.
     */
    let dismissed: HTMLElement | undefined;

    /** What the pointer is on, if that explains itself without a click. */
    let peeked: { word: HTMLElement; level: HTMLElement } | undefined;
    const endPeek = () => {
        peeked?.level.remove();
        peeked = undefined;
    };
    /** The word may also go away under a pointer that rests, such as with the monster it is about. */
    const watchPeek = () => {
        if (!peeked) return;
        if (peeked.word.matches(':hover') && peeked.word.checkVisibility())
            requestAnimationFrame(watchPeek);
        else endPeek();
    };
    window.addEventListener('pointerover', ({ target }) => {
        const word = findPeekable(target);
        if (word !== dismissed) dismissed = undefined;
        if (!word || word === dismissed || word === peeked?.word || levels.length > 0) return;
        const keyword = getKeyword(getKeywords(getContent()), word.dataset.keyword ?? '');
        if (!keyword) return;
        endPeek();
        const beside = word.closest('[data-keywords]') ?? word;
        const level = createLevel(word, keyword, beside.getBoundingClientRect());
        level.dataset.peeking = '';
        peeked = { word, level };
        requestAnimationFrame(watchPeek);
    });

    /** What they explain may go away without the pointer moving, such as a panel closed by its key. */
    const watchOrigin = () => {
        if (levels.length === 0) return;
        if (origin?.checkVisibility()) requestAnimationFrame(watchOrigin);
        else close();
    };

    const open = (word: HTMLElement) => {
        const keyword = getKeyword(getKeywords(getContent()), word.dataset.keyword ?? '');
        if (!keyword) return;
        endPeek();
        const depth = levels.findIndex((level) => level.contains(word));
        if (depth < 0) {
            close();
            origin = word.closest<HTMLElement>('[data-keywords]') ?? word;
            origin.dataset.held = '';
        } else {
            // A keyword in an earlier explanation replaces those opened after it.
            closeFrom(depth + 1);
        }
        const beside = depth < 0 ? origin : levels[depth];
        const screen = create('screen', stack);
        screen.addEventListener('click', ({ clientX, clientY }) =>
            clickScreen(screen, clientX, clientY),
        );
        screens.push(screen);
        const level = createLevel(word, keyword, (beside ?? word).getBoundingClientRect());
        level.dataset.keywords = '';
        levels.push(level);
        if (depth < 0) requestAnimationFrame(watchOrigin);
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
    /**
     * The tooltip they came from and the explanations before the last are under its screen, but
     * their keywords still open explanations. Anywhere else closes the explanation of the screen.
     */
    const clickScreen = (screen: HTMLElement, x: number, y: number) => {
        const under = document
            .elementsFromPoint(x, y)
            .find((element) => element !== stack && !screens.some((other) => other === element));
        const word = under?.closest<HTMLElement>('[data-keyword]');
        if (word && (origin?.contains(word) || levels.some((level) => level.contains(word))))
            open(word);
        else closeFrom(screens.indexOf(screen));
    };
    window.addEventListener(
        'keydown',
        (event) => {
            // Escape while typing, such as in the report box, is for that box.
            if (event.code !== 'Escape' || levels.length === 0 || isTyping(event)) return;
            closeFrom(levels.length - 1);
            dismissed = findPeekable(document.elementFromPoint(pointer.x, pointer.y));
            event.stopImmediatePropagation();
            event.preventDefault();
        },
        { capture: true },
    );
}
