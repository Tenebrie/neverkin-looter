import { expect, it } from 'vitest';
import type { CraftDef } from '../../sim/items.ts';
import { items } from '../allItems.ts';

/** How likely each place on a wheel of this size is, from the next one to the one before. */
function listChances(craft: CraftDef | undefined, size: number): number[] {
    const weights = Array.from(
        { length: size - 1 },
        (_, index) => craft?.weigh(index + 1, size) ?? 0,
    );
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    return weights.map((weight) => weight / total);
}

it('turns to the next or the previous one, whatever the size of the wheel', () => {
    expect(listChances(items.windingKey.craft, 5)).toEqual([1, 0, 0, 0]);
    expect(listChances(items.unwindingKey.craft, 5)).toEqual([0, 0, 0, 1]);
    expect(listChances(items.windingKey.craft, 2)).toEqual([1]);
    expect(listChances(items.unwindingKey.craft, 2)).toEqual([1]);
});

it('gives those next to it disadvantage, as with two dice, where there are others', () => {
    const [next = 0, second = 0, , , , , , previous = 0] = listChances(items.overwoundKey.craft, 9);
    expect(next + previous).toBeCloseTo((2 / 8) ** 2);
    expect(next).toBeCloseTo(previous);
    expect(second).toBeCloseTo((1 - (2 / 8) ** 2) / 6);
    expect(listChances(items.overwoundKey.craft, 3)).toEqual([0.5, 0.5]);
    expect(listChances(items.overwoundKey.craft, 2)).toEqual([1]);
});
