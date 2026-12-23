import { expect, it } from 'vitest';
import { moveAbove } from './dropLabels.ts';

const box = (left: number, top: number) => ({ left, right: left + 100, top, bottom: top + 20 });

it('moves a name above every other, also above one that it only meets on its way up', () => {
    const moved = box(0, 100);
    // The upper one is asked first, before the lower one pushes the name into it.
    moveAbove(moved, [box(0, 75), box(0, 95)]);
    expect(moved).toMatchObject({ top: 53, bottom: 73 });
});
