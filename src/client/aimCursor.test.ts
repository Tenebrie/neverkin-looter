import { expect, it } from 'vitest';
import type { SimEvent } from '../sim/events.ts';
import { createAimCursor } from './aimCursor.ts';

const SELF = 1;
const hitBy = (source: number, target: number): SimEvent => ({
    ...{ type: 'hit', source, target, amount: 5, damageType: 'physical' },
});
const draw = (color: string) => `url("data:image/svg+xml,<path fill='%23${color}'/>") 4 3, default`;
const cursors = { usual: draw('ff4080'), opponent: draw('ff0000') };

function setUp() {
    const style = { cursor: '' };
    const cursor = createAimCursor({ style }, cursors);
    return (time: number, events: SimEvent[] = [], isOnOpponent = false) => {
        cursor.update({ isOnOpponent, events, self: SELF, time });
        return style.cursor;
    };
}
/** How green what is shown is, which neither of them is much by itself. */
const getGreen = (cursor: string) => parseInt(/%23..(..)/.exec(cursor)?.[1] ?? '', 16);

it('is another one on an opponent', () => {
    const update = setUp();
    expect(update(0)).toBe(cursors.usual);
    expect(update(10, [], true)).toBe(cursors.opponent);
    expect(update(20)).toBe(cursors.usual);
});

it.each([
    ['on nobody', false, cursors.usual],
    ['on an opponent', true, cursors.opponent],
])('lights up with our own hits and fades, %s', (_, isOn, own) => {
    const update = setUp();
    expect(update(0, [hitBy(2, 3), hitBy(2, SELF)], isOn)).toBe(own);
    const lit = update(1000, [hitBy(SELF, 2)], isOn);
    expect(lit).toContain('%23ffffff');
    // Until the browser has read that picture, and never the system's arrow.
    expect(lit.endsWith(`, ${own}`)).toBe(true);
    const later = [1100, 1250, 1400].map((time) => getGreen(update(time, [], isOn)));
    expect(later).toEqual([...later].sort((a, b) => b - a));
    expect(new Set(later).size).toBe(3);
    // Another one lights it up again.
    expect(update(1450, [hitBy(SELF, 2)], isOn)).toContain('%23ffffff');
    expect(update(1700, [], isOn)).not.toBe(own);
    expect(update(1960, [], isOn)).toBe(own);
});
