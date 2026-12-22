import { expect, it } from 'vitest';
import { orderHand } from './buffBar.ts';

const count = (name: string, stacks: number) => ({ name, stacks });

it('keeps cards in the order they came, with the newest at the end', () => {
    let hand = orderHand([], [count('moon', 1)]);
    hand = orderHand(hand, [count('death', 1), count('moon', 1)]);
    hand = orderHand(hand, [count('death', 1), count('moon', 2)]);
    expect(hand).toEqual(['moon', 'death', 'moon']);
    // The oldest copies stay in place when one goes.
    expect(orderHand(hand, [count('death', 1), count('moon', 1)])).toEqual(['moon', 'death']);
    expect(orderHand(hand, [])).toEqual([]);
});
