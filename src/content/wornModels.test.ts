import { expect, it } from 'vitest';
import { fitsSlot } from '../sim/api.ts';
import { cervitaurBody } from './bodies/cervitaurBody.ts';
import { humanBody } from './bodies/humanBody.ts';
import { content } from './gameContent.ts';

it.each([
    ['human', humanBody],
    ['cervitaur', cervitaurBody],
])('shows everything that a %s can wear, apart from weapons', (_name, body) => {
    const unseen = Object.entries(content.items)
        .filter(([, item]) =>
            body.slots.some((slot) => slot.takes !== 'weapon' && fitsSlot(item, slot)),
        )
        .filter(([, item]) => !item.wornModel)
        .map(([kind]) => kind);
    expect(unseen).toEqual([]);
});
