import { expect, it } from 'vitest';
import { fitsSlot } from '../sim/api.ts';
import { humanBody } from './bodies/humanBody.ts';
import { content } from './gameContent.ts';

it('shows everything that a human can wear, apart from weapons', () => {
    const unseen = Object.entries(content.items)
        .filter(([, item]) =>
            humanBody.slots.some((slot) => slot.takes !== 'weapon' && fitsSlot(item, slot)),
        )
        .filter(([, item]) => !item.wornModel)
        .map(([kind]) => kind);
    expect(unseen).toEqual([]);
});
