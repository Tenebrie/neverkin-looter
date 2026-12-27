/** How soon a list has come to where the wheel wants it, per second. It speeds up and slows down on the way. */
const QUICK = 30;
/** Close enough to be there, in pixels. */
const THERE = 0.25;
/** Slow enough to stop there, in pixels per second. */
const STILL = 20;

/** Over how many pixels a list fades at an end that it goes on beyond. */
const FADE = 36;

/** Browsers only show text at whole pixels of the screen, wherever a list is scrolled to. */
const roundToScreen = (length: number) =>
    Math.round(length * window.devicePixelRatio) / window.devicePixelRatio;

/**
 * How far a list is scrolled on the screen, and how much further up that is than the page says. Paint that goes by
 * this moves together with the text on it, rather than between the pixels.
 */
export const getScrolled = ({ scrollTop }: Element) => {
    const shown = roundToScreen(scrollTop);
    return { shown, further: shown - scrollTop };
};

/** Something that is `away` from where it goes, after some time. It gets there softly and stays, like a good door. */
export const approach = (away: number, speed: number, seconds: number) => {
    const push = speed + QUICK * away;
    const left = Math.exp(-QUICK * seconds);
    return {
        away: (away + push * seconds) * left,
        speed: (speed - QUICK * push * seconds) * left,
    };
};

/** How much of a list is out of sight above and below, as far as that matters to how it fades. */
export const getHidden = ({ scrollTop, scrollHeight, clientHeight }: Element) => ({
    above: Math.min(FADE, scrollTop),
    below: Math.min(FADE, Math.max(0, scrollHeight - clientHeight - scrollTop)),
});

/**
 * Scrolls the lists inside of `root` that have `data-scrolls`, a frame at a time. Browsers scroll by themselves
 * whenever they like, and beyond the ends, so what is painted on a canvas would lag behind the text on it.
 */
export function createPaintedScrolling(root: HTMLElement) {
    const moving = new Map<Element, { away: number; speed: number; goal: number }>();
    /** Where each list was in the last frame. */
    let seen = new Map<Element, number>();
    root.addEventListener(
        'wheel',
        (event) => {
            const { target, deltaY, ctrlKey } = event;
            const list = target instanceof Element && target.closest('[data-scrolls]');
            if (!list || ctrlKey) return;
            event.preventDefault();
            const before = moving.get(list) ?? { away: 0, speed: 0, goal: list.scrollTop };
            const end = list.scrollHeight - list.clientHeight;
            const goal = Math.min(end, Math.max(0, before.goal + deltaY));
            moving.set(list, { ...before, away: before.away + before.goal - goal, goal });
        },
        { passive: false },
    );
    return {
        /** Call every frame, before painting. Returns whether anything has scrolled, in whichever way. */
        move(seconds: number): boolean {
            for (const [list, { away, speed, goal }] of moving) {
                const next = approach(away, speed, seconds);
                const isThere = Math.abs(next.away) < THERE && Math.abs(next.speed) < STILL;
                list.scrollTop = roundToScreen(isThere ? goal : goal + next.away);
                if (isThere) moving.delete(list);
                else moving.set(list, { ...next, goal });
            }
            const before = seen;
            const lists = [...root.querySelectorAll<HTMLElement>('[data-scrolls]')];
            for (const list of lists) {
                const { above, below } = getHidden(list);
                list.style.setProperty('--above', `${above}px`);
                list.style.setProperty('--below', `${below}px`);
            }
            seen = new Map(lists.map((list) => [list, list.scrollTop]));
            return lists.some((list) => (before.get(list) ?? 0) !== list.scrollTop);
        },
    };
}
