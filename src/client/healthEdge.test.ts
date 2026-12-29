import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { followEdge, getHealthEdge } from './healthEdge.ts';

const body = { radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 100, skills: [] };
const content: Content = {
    room: { width: 10, height: 10 },
    words: { lowHealth: 0.4, stationary: 1, recently: 4 },
    actors: { hero: { ...body, team: 'players' } },
    skills: {},
};
const at = (health: number) => {
    const hero = spawnActor(createWorld(), content, 'hero', { x: 0, y: 0 });
    return getHealthEdge(content, { ...hero, health });
};

it('glows from low health on, more the lower it is, and not for the dead', () => {
    expect(at(100)).toBe(0);
    expect(at(41)).toBe(0);
    expect(at(39)).toBeGreaterThan(0.3);
    expect(at(20)).toBeGreaterThan(at(39));
    expect(at(5)).toBe(1);
    expect(at(0)).toBe(0);
});

it('comes and goes slowly, and only one way at a time', () => {
    let shown = 0;
    const seen = Array.from({ length: 180 }, () => (shown = followEdge(shown, 1, 1 / 60)));
    expect(seen[0]).toBeLessThan(0.05);
    expect(seen.every((value, index) => value >= (seen[index - 1] ?? 0))).toBe(true);
    expect(shown).toBeGreaterThan(0.98);
    for (let i = 0; i < 300; i++) shown = followEdge(shown, 0, 1 / 60);
    expect(shown).toBe(0);
});
