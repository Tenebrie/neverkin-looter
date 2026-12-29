import { expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { createRecentHits, weighHit } from './recentHits.ts';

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

it('lights up whoever only shares a hit much less, as a whole crowd does so at once', () => {
    const world = createWorld(1);
    const rat = spawnActor(world, content, 'rat', { x: 0, y: 0 });
    const flash = (more: object) => {
        const hits = createRecentHits(content);
        const hit = { type: 'hit', source: 9, target: rat.id, amount: 5 } as const;
        hits.record({ ...hit, damageType: 'physical', ...more }, new Map([[rat.id, rat]]), 1);
        return hits.flashOf(rat.id, 1);
    };
    expect(flash({ cause: 'shared', from: 8 })).toBeGreaterThan(0);
    expect(flash({ cause: 'shared', from: 8 })).toBeLessThan(flash({}) / 3);
});
