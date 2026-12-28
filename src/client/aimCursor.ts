import type { SimEvent } from '../sim/events.ts';
import { css } from './elements.ts';
import { tunable, tunableColor } from './tuning.ts';

const flashColor = tunableColor(
    'cursor.flash',
    0xffffff,
    'What the cursor lights up in with a hit',
);
const flashSeconds = tunable('cursor.fades', 0.5, {
    least: 0.05,
    most: 3,
    help: 'How long the cursor takes to get its own colour back after a hit, in seconds',
});
/** In how many steps it fades. The browser takes each as a new picture, so there is no use in one for every frame. */
const STEPS = 12;

/** The colour that fills a cursor, in the picture that the page's style has of it. */
const FILL = /fill='%23([0-9a-f]{6})'/;

/** A colour this far on the way to another, from 0 to 1. */
const mixColors = (from: number, to: number, share: number): number =>
    [16, 8, 0].reduce((mixed, shift) => {
        const [a, b] = [(from >> shift) & 255, (to >> shift) & 255];
        return mixed | (Math.round(a + (b - a) * share) << shift);
    }, 0);

/** The same cursor, lit up by so much. Its usual one is shown for as long as the browser hasn't read this one yet. */
const lightUp = (cursor: string, share: number): string => {
    const color = parseInt(FILL.exec(cursor)?.[1] ?? '', 16);
    if (share <= 0 || Number.isNaN(color)) return cursor;
    const lit = css(mixColors(color, flashColor.value, share)).slice(1);
    const [picture = ''] = cursor.replace(FILL, `fill='%23${lit}'`).split(/,\s*\w+\s*$/);
    return `${picture}, ${cursor}`;
};

/**
 * The cursor over the picture of the world: another one on an opponent, and each of our hits lights up whichever it is, which
 * then fades. Panels keep their own.
 */
export function createAimCursor(
    picture: { style: Pick<CSSStyleDeclaration, 'cursor'> },
    /** As the page's style has them. */
    cursors: { usual: string; opponent: string },
) {
    let hitAt = -Infinity;
    let shown: string | undefined;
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
            if (isHit) hitAt = time;
            const left = Math.max(0, 1 - (time - hitAt) / 1000 / flashSeconds.value);
            const step = Math.ceil(left * STEPS);
            // Anything written there has the browser work out styles again.
            const key = `${isOnOpponent}:${step}`;
            if (key === shown) return;
            shown = key;
            const cursor = isOnOpponent ? cursors.opponent : cursors.usual;
            picture.style.cursor = lightUp(cursor, step / STEPS);
        },
    };
}
