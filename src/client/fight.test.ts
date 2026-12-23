import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Actor } from '../sim/world.ts';
import { createFight, FIGHT_RANGE, FIGHT_TICKS } from './fight.ts';

const content = {
    actors: { hero: { team: 'players' }, rat: { team: 'monsters' } },
} as unknown as Content;
const actorAt = (id: number, kind: string, x: number, health = 10) =>
    ({ id, kind, health, position: { x, y: 0 } }) as Actor;
const hero = actorAt(1, 'hero', 0);
const friend = actorAt(2, 'hero', 1);
const rat = actorAt(3, 'rat', 2);
const hit = (source: number, target: number) => ({ type: 'hit', source, target }) as SimEvent;

it.each([
    ['given', hit(hero.id, rat.id)],
    ['taken', hit(rat.id, hero.id)],
])('goes on for a while after a hit %s', (_, event) => {
    const fight = createFight(content);
    expect(fight.update(hero, [hero, rat], [], 0)).toBe(false);
    expect(fight.update(hero, [hero, rat], [event], 1)).toBe(true);
    expect(fight.update(hero, [hero, rat], [], FIGHT_TICKS)).toBe(true);
    expect(fight.update(hero, [hero, rat], [], 1 + FIGHT_TICKS)).toBe(false);
});

it('ends at once when nobody is left to fight nearby', () => {
    const fight = createFight(content);
    const far = actorAt(4, 'rat', FIGHT_RANGE + 1);
    const blow = [hit(hero.id, rat.id)];
    expect(fight.update(hero, [hero, friend, far], blow, 0)).toBe(false);
    expect(fight.update(hero, [hero, { ...rat, health: 0 }], blow, 0)).toBe(false);
});

it("is not started by a friend's fight", () => {
    const fight = createFight(content);
    expect(fight.update(hero, [hero, friend, rat], [hit(friend.id, rat.id)], 0)).toBe(false);
});
