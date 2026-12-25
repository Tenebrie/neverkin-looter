import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { createTileColumns, describeStacks } from './statusTiles.ts';

it('puts every buildup under what it leads to, and keeps its column when it breaks out', () => {
    const columns = createTileColumns(content);
    const first = columns.place(['heat', 'slowed', 'airborneBuildUp']);
    expect(first.get('heat')).toEqual({ column: 1, row: 'buildUp' });
    expect(first.get('slowed')).toEqual({ column: 2, row: 'alone' });
    expect(first.get('airborneBuildUp')).toEqual({ column: 3, row: 'buildUp' });
    // In another order, as buffs that are given again are.
    const next = columns.place(['airborne', 'airborneBuildUp', 'slowed', 'burning']);
    expect(next.get('burning')).toEqual({ column: 1, row: 'status' });
    expect(next.get('airborne')).toEqual({ column: 3, row: 'status' });
    expect(next.get('airborneBuildUp')).toEqual({ column: 3, row: 'buildUp' });
    // What is gone makes room.
    expect(columns.place(['airborne']).get('airborne')?.column).toBe(1);
});

it('says how many there are, however many, but not of what fills up', () => {
    expect(describeStacks(content, 'burning', 1)).toBe('');
    expect(describeStacks(content, 'burning', 14)).toBe('14');
    expect(describeStacks(content, 'poisoned', 2000)).toBe('200');
    expect(describeStacks(content, 'heat', 40)).toBe('');
});
