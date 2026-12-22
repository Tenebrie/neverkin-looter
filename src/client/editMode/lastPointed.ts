import type { Vec2 } from '../../sim/world.ts';

/** How long the pointer rests on another before it counts, in milliseconds. */
export const SWITCH_MS = 400;

/**
 * Remembers who the pointer was last on, by id, so that it can leave them for the frame that tells about
 * them. On its way there it may cross others, which only count once it rests on them.
 */
export function createLastPointed() {
    let kept: number | undefined;
    let last: Vec2 = { x: -1, y: -1 };
    let restsSince = 0;
    return {
        /**
         * Call once a frame. `isBusy` is while the pointer is on the interface, whoever is behind it,
         * and `now` in milliseconds.
         */
        update: (
            id: number | undefined,
            {
                isOn,
                isBusy,
                pointer,
                now,
            }: { isOn: boolean; isBusy: boolean; pointer: Vec2; now: number },
        ): number | undefined => {
            if (pointer.x !== last.x || pointer.y !== last.y) [last, restsSince] = [pointer, now];
            const isAnother =
                id !== undefined && (kept === undefined || now - restsSince >= SWITCH_MS);
            if (!isOn || (!isBusy && isAnother)) kept = id;
            return kept;
        },
    };
}
