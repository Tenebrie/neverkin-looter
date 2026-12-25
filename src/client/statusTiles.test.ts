import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { createTileColumns, describeStacks } from './statusTiles.ts';

it('puts every buildup under what it leads to, and keeps its column when it breaks out', () => {
    const columns = createTileColumns(content);
    const first = columns.place(['heat', 'slowed', 'airborneBuildUp'], 0);
    expect(first.get('heat')).toEqual({ column: 1, row: 'buildUp' });
    expect(first.get('slowed')).toEqual({ column: 2, row: 'alone' });
    expect(first.get('airborneBuildUp')).toEqual({ column: 3, row: 'buildUp' });
    // In another order, as buffs that are given again are.
    const next = columns.place(['airborne', 'airborneBuildUp', 'slowed', 'burning'], 1);
    expect(next.get('burning')).toEqual({ column: 1, row: 'status' });
    expect(next.get('airborne')).toEqual({ column: 3, row: 'status' });
    expect(next.get('airborneBuildUp')).toEqual({ column: 3, row: 'buildUp' });
});

it('never moves a tile when others leave, and fills their columns only after a while', () => {
    const columns = createTileColumns(content);
    const at = (buff: string, buffs: string[], time: number) =>
        columns.place(buffs, time).get(buff)?.column;
    columns.place(['heat', 'slowed', 'cuts'], 0);
    expect(at('cuts', ['cuts'], 1)).toBe(3);
    // Something new doesn't take what the others may still come back to.
    expect(at('toxin', ['toxin', 'cuts'], 2)).toBe(4);
    expect(at('burning', ['burning', 'toxin', 'cuts'], 3)).toBe(1);
    expect(at('chilled', ['chilled', 'burning', 'toxin', 'cuts'], 20)).toBe(2);
    expect(at('cuts', ['chilled', 'burning', 'toxin', 'cuts'], 21)).toBe(3);
    // With nothing left, they start over.
    columns.place([], 22);
    expect(at('cuts', ['cuts'], 23)).toBe(1);
});

it('says how many there are, however many, but not of what fills up', () => {
    expect(describeStacks(content, 'burning', 1)).toBe('');
    expect(describeStacks(content, 'burning', 14)).toBe('14');
    expect(describeStacks(content, 'poisoned', 2000)).toBe('200');
    expect(describeStacks(content, 'heat', 40)).toBe('');
});
