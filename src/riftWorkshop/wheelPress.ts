import type { Point } from './planEditor.ts';

/** From how many pixels on a press with the wheel button is a drag. */
const DRAG_FROM = 3;

/** A press with the wheel button, which is a tap until the pointer has been far enough away once. */
export function startWheelPress(from: Point) {
    let last = from;
    let isTap = true;
    return {
        /** Whether it would do what a tap does, if it ended now. */
        get isTap() {
            return isTap;
        },
        /** How far to move what is dragged, now that the pointer is here. */
        move(to: Point): Point {
            if (isTap && Math.hypot(to.x - from.x, to.y - from.y) < DRAG_FROM)
                return { x: 0, y: 0 };
            isTap = false;
            const by = { x: to.x - last.x, y: to.y - last.y };
            last = to;
            return by;
        },
    };
}
