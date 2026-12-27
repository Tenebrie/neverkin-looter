import { expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import { getLightLeft } from './lightLeft.ts';

const buffs = { dusk: { vfx: { dims: 0.6 } }, night: { vfx: { dims: 0.2 } }, plain: {} };
const content = { actors: {}, skills: {}, buffs } as unknown as Content;
const having = (...names: string[]) => ({
    buffs: Object.fromEntries(names.map((name) => [name, { stacks: 1, source: 1, ticksLeft: 60 }])),
});

it('is all there without a buff that dims, and otherwise what the darkest one leaves', () => {
    expect(getLightLeft(content, [])).toBe(1);
    expect(getLightLeft(content, [having('plain')])).toBe(1);
    expect(getLightLeft(content, [having('dusk'), having('plain', 'night')])).toBe(0.2);
});
