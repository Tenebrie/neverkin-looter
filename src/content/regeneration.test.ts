import { expect, it } from 'vitest';
import type { AilmentContext } from '../sim/ailments.ts';
import { regrow } from './ailments.ts';

/** Someone with this much health, whom Life heals by these amounts. Returns their stacks after each. */
function heal(maxHealth: number, amounts: readonly number[], buildUp = 1): number[] {
    let stacks = 0;
    const ctx = {
        ...{ maxHealth, buildUp, strength: 1 },
        stacksOf: () => stacks,
        give: (_buff: string, more = 1) => (stacks += more),
        take: (_buff: string, fewer = 0) => (stacks -= fewer),
    } as unknown as AilmentContext;
    return amounts.map((amount) => {
        regrow(ctx, amount);
        return stacks;
    });
}

it('grows with what is healed and with the buildup, and with the smallest heal by a little', () => {
    const [one = 0, two = 0] = heal(1e6, [10, 10]);
    expect(two).toBe(one * 2);
    expect(heal(1e6, [30])).toEqual([one * 3]);
    expect(heal(1e6, [10], 1.5)).toEqual([one * 1.5]);
    expect(heal(1e6, [0.0001])).toEqual([1]);
});

it('stops growing at a limit that goes by maximum health', () => {
    const [small = 0, again = 0] = heal(100, [1e6, 1e6]);
    expect(again).toBe(small);
    expect(heal(200, [1e6])[0]).toBeCloseTo(small * 2, -1);
});
