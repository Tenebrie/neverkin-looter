import { expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import type { ItemDrop } from '../../sim/loot.ts';
import { DROP_SECONDS } from '../render/renderer.ts';
import { describeDrops } from './dropViews.ts';

const content: Content = {
    room: { width: 10, height: 10 },
    actors: {},
    skills: {},
    items: { cap: { name: 'Cap', wornOn: 'head', shape: ['#'], icon: 'M0 0 Z' } },
};
const cap: ItemDrop = {
    ...{ id: 7, item: { id: 7, kind: 'cap' }, droppedAt: 600 },
    ...{ position: { x: 1, y: 0 }, from: { x: 0, y: 0 } },
};
const ageAt = (tick: number) => describeDrops(content, [cap], tick).drops[0]?.age;

it('drops from the beginning, as time goes by on screen', () => {
    expect(ageAt(600)).toBe(0);
    expect(ageAt(630)).toBeCloseTo(0.5);
});

it('has what is put on the ground lie there while time stands still', () => {
    expect(ageAt(595)).toBe(DROP_SECONDS);
});
