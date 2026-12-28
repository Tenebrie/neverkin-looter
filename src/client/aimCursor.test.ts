import { expect, it } from 'vitest';
import type { SimEvent } from '../sim/events.ts';
import { createAimCursor } from './aimCursor.ts';

const SELF = 1;
const hitBy = (source: number, target: number): SimEvent => ({
    ...{ type: 'hit', source, target, amount: 5, damageType: 'physical' },
});

it('is coloured on an opponent, and lit for a moment by our own hits', () => {
    const dataset: DOMStringMap = {};
    const cursor = createAimCursor({ dataset });
    const update = (time: number, events: SimEvent[] = [], isOnOpponent = true) => {
        cursor.update({ isOnOpponent, events, self: SELF, time });
        return dataset.aim;
    };
    expect(update(0, [], false)).toBeUndefined();
    expect(update(10)).toBe('opponent');
    expect(update(20, [hitBy(2, 3)])).toBe('opponent');
    expect(update(30, [hitBy(2, SELF)])).toBe('opponent');
    expect(update(40, [hitBy(SELF, 2)])).toBe('hit');
    expect(update(60)).toBe('hit');
    expect(update(200)).toBe('opponent');
    expect(update(210, [hitBy(SELF, 2)], false)).toBeUndefined();
});
