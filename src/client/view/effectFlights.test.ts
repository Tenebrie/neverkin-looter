import { expect, it } from 'vitest';
import { content } from '../../content/gameContent.ts';
import type { Content } from '../../sim/content.ts';
import { EFFECT_FLIGHTS } from '../render/renderer.ts';

it('stops everything at walls that ends in the first one it hits', () => {
    const skills = Object.entries((content as Content).skills);
    const landing = skills.filter(([, { vfx }]) => vfx?.castLands);
    expect(landing.length).toBeGreaterThan(0);
    const past = landing.filter(([, { vfx }]) => !vfx?.cast || !(vfx.cast in EFFECT_FLIGHTS));
    expect(past.map(([name]) => name)).toEqual([]);
});
