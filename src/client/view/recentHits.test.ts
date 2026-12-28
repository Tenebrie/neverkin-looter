import { expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { weighHit } from './recentHits.ts';

const body = { radius: 0.5, acceleration: 1, maxHealth: 100, moveSpeed: 1, skills: [] };
const content: Content = {
    room: { width: 10, height: 10 },
    actors: { hero: { ...body, team: 'players' }, rat: { ...body, team: 'monsters' } },
    skills: {},
    buffs: {},
};

it('shows a hit on a player by how much it hurt, and all of any on a monster', () => {
    const world = createWorld(1);
    const [hero, rat] = ['hero', 'rat'].map((kind) =>
        spawnActor(world, content, kind, { x: 0, y: 0 }),
    );
    if (!hero || !rat) throw new Error('Nobody is there');
    const scratch = weighHit(content, hero, 1);
    expect(scratch).toBeGreaterThan(0);
    expect(weighHit(content, hero, 5)).toBeGreaterThan(scratch);
    expect(weighHit(content, hero, 40)).toBe(1);
    expect(weighHit(content, rat, 1)).toBe(1);
});
