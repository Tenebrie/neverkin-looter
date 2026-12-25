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
const ageAt = (tick: number, isPaused = false) =>
    describeDrops(content, [cap], tick, isPaused).drops[0]?.age;

it('drops nothing before what it falls out of is seen to die, and then from the beginning', () => {
    expect(ageAt(595)).toBeUndefined();
    expect(ageAt(600)).toBe(0);
    expect(ageAt(630)).toBeCloseTo(0.5);
});

it('has everything on the ground while time stands still', () => {
    expect(ageAt(595, true)).toBe(DROP_SECONDS);
});
