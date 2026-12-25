import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { getOutcome } from '../sim/buffs.ts';
import type { BuffDef } from '../sim/buffs.ts';
import { createStatusTiles, describeStacks } from './statusTiles.ts';

const wear = (buffs: Record<string, number>) => ({
    buffs: Object.fromEntries(
        Object.entries(buffs).map(([name, stacks]) => [name, { stacks, ticksLeft: 60, source: 1 }]),
    ),
});
function setUp() {
    const tiles = createStatusTiles(content);
    return (buffs: Record<string, number>, time = 0) =>
        tiles.arrange(wear(buffs), Object.keys(buffs), time);
}

it('is faint while a status only builds up, and fills on once it is there', () => {
    const arrange = setUp();
    expect(arrange({ heat: 40 })).toEqual([
        expect.objectContaining({ buff: 'heat', filled: 0.4, isFaint: true, count: '' }),
    ]);
    // In any order.
    for (const buffs of [
        { heat: 20, burning: 14 },
        { burning: 14, heat: 20 },
    ])
        expect(arrange(buffs)).toEqual([
            expect.objectContaining({ buff: 'burning', filled: 0.2, isFaint: false, count: '14' }),
        ]);
    expect(arrange({ burning: 1 })).toEqual([
        expect.objectContaining({ buff: 'burning', filled: undefined, isFaint: false, count: '' }),
    ]);
});

it('says what waits, and that a chill does something before it freezes', () => {
    const arrange = setUp();
    expect(arrange({ airborne: 1, airborneBuildUp: 50 })).toEqual([
        expect.objectContaining({ buff: 'airborne', filled: 0.5, isWaiting: true }),
    ]);
    expect(arrange({ chilled: 50 })).toEqual([
        expect.objectContaining({ buff: 'chilled', filled: 0.5, isFaint: false }),
    ]);
});

it('never moves a tile when others leave, and fills their columns only after a while', () => {
    const arrange = setUp();
    const at = (buff: string, buffs: string[], time: number) =>
        arrange(Object.fromEntries(buffs.map((name) => [name, 1])), time).find(
            (tile) => tile.buff === buff,
        )?.column;
    expect(at('cuts', ['heat', 'slowed', 'cuts'], 0)).toBe(3);
    expect(at('cuts', ['cuts'], 1)).toBe(3);
    // Something new doesn't take what the others may still come back to.
    expect(at('toxin', ['toxin', 'cuts'], 2)).toBe(4);
    expect(at('burning', ['burning', 'toxin', 'cuts'], 3)).toBe(1);
    expect(at('chilled', ['chilled', 'burning', 'toxin', 'cuts'], 20)).toBe(2);
    expect(at('wounded', ['chilled', 'burning', 'toxin', 'wounded'], 21)).toBe(3);
    // With nothing left, they start over.
    arrange({}, 22);
    expect(at('cuts', ['cuts'], 23)).toBe(1);
});

it('gives a buildup the icon of what it leads to, as the two share a tile', () => {
    const buffs: Record<string, BuffDef> = content.buffs;
    for (const [name, { icon, condition }] of Object.entries(buffs)) {
        const status = getOutcome(content, name);
        if (status === undefined || condition) continue;
        expect(icon, name).toBe(buffs[status]?.icon);
    }
});

it('says how many there are, however many, but not of what fills up', () => {
    expect(describeStacks(content, 'burning', 1)).toBe('');
    expect(describeStacks(content, 'burning', 14)).toBe('14');
    expect(describeStacks(content, 'poisoned', 2000)).toBe('200');
    expect(describeStacks(content, 'heat', 40)).toBe('');
});
