import { expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { createRecentDamage } from './recentDamage.ts';

const body = { radius: 0.5, acceleration: 1, maxHealth: 100, moveSpeed: 1, skills: [] };
const theme = { hot: 1, main: 2, deep: 3 };
const content: Content = {
    room: { width: 10, height: 10 },
    actors: { hero: { ...body, team: 'players' }, rat: { ...body, team: 'monsters' } },
    skills: {},
    buffs: {},
    glossary: { evasion: { name: 'Evasion', description: '', theme } },
};

it('says that we evaded a hit, and what is left of one that we evaded in part', () => {
    const world = createWorld(1);
    const [hero, friend, rat] = ['hero', 'hero', 'rat'].map((kind) =>
        spawnActor(world, content, kind, { x: 0, y: 0 }),
    );
    if (!hero || !friend || !rat) throw new Error('Nobody is there');
    const actors = new Map(world.actors.map((actor) => [actor.id, actor]));
    const damage = createRecentDamage(content);
    const about = { source: rat.id, target: hero.id };
    const events: SimEvent[] = [
        { type: 'evade', ...about, amount: 9 },
        { type: 'hit', ...about, amount: 4, evaded: 5, damageType: 'physical' },
        // What others evade is theirs to know.
        { type: 'evade', source: rat.id, target: friend.id, amount: 9 },
    ];
    for (const event of events) damage.record(event, actors, 0, hero.id);
    expect(damage.view(0)).toMatchObject([
        { text: 'Evaded', color: 2, kind: 'evaded', lane: 0 },
        { amount: 4, kind: 'taken', lane: 1 },
    ]);
});
