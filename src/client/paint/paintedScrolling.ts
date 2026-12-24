/** How soon a list has come to where the wheel wants it, per second. */
const QUICK = 35;
/** Close enough to be there, in pixels. */
const THERE = 0.5;

/**
 * Scrolls the lists inside of `root` that have `data-scrolls`, a frame at a time. Browsers scroll by themselves
 * whenever they like, and beyond the ends, so what is painted on a canvas would lag behind the text on it.
 */
export function createPaintedScrolling(root: HTMLElement) {
    const moving = new Map<Element, { at: number; goal: number }>();
    /** Where each list was in the last frame. */
    let seen = new Map<Element, number>();
    root.addEventListener(
        'wheel',
        (event) => {
            const { target, deltaY, ctrlKey } = event;
            const list = target instanceof Element && target.closest('[data-scrolls]');
            if (!list || ctrlKey) return;
            event.preventDefault();
            const { at, goal } = moving.get(list) ?? { at: list.scrollTop, goal: list.scrollTop };
            const end = list.scrollHeight - list.clientHeight;
            moving.set(list, { at, goal: Math.min(end, Math.max(0, goal + deltaY)) });
        },
        { passive: false },
    );
    return {
        /** Call every frame, before painting. Returns whether anything has scrolled, in whichever way. */
        move(seconds: number): boolean {
            for (const [list, { at, goal }] of moving) {
                const next = goal + (at - goal) * Math.exp(-seconds * QUICK);
                const isThere = Math.abs(goal - next) < THERE;
                list.scrollTop = isThere ? goal : next;
                if (isThere) moving.delete(list);
                else moving.set(list, { at: next, goal });
            }
            const before = seen;
            const lists = [...root.querySelectorAll('[data-scrolls]')];
            seen = new Map(lists.map((list) => [list, list.scrollTop]));
            return lists.some((list) => (before.get(list) ?? 0) !== list.scrollTop);
        },
    };
}
