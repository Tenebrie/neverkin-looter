import type { SimEvent } from '../sim/events.ts';

/** How long the cursor lights up with a hit, in milliseconds. Shorter than any two attacks are apart. */
const LIT_FOR = 90;

/** What the cursor says, as `data-aim` on the page. Only the picture of the world goes by it, and panels above keep their own. */
type Aim = 'opponent' | 'hit';

/** Colours the cursor while it is on an opponent, and lights it up with each of our hits. */
export function createAimCursor(page: Pick<HTMLElement, 'dataset'>) {
    let litUntil = -Infinity;
    let shown: Aim | undefined;
    return {
        /** Call once per frame. `time` is in milliseconds. */
        update({
            isOnOpponent,
            events,
            self,
            time,
        }: {
            isOnOpponent: boolean;
            events: readonly SimEvent[];
            self: number;
            time: number;
        }): void {
            const isHit = events.some(
                (event) =>
                    event.type === 'hit' &&
                    event.source === self &&
                    event.target !== self &&
                    event.amount > 0,
            );
            if (isHit) litUntil = time + LIT_FOR;
            const aim = !isOnOpponent ? undefined : time < litUntil ? 'hit' : 'opponent';
            // Anything written there has the browser work out styles again.
            if (aim === shown) return;
            shown = aim;
            if (aim) page.dataset.aim = aim;
            else delete page.dataset.aim;
        },
    };
}
