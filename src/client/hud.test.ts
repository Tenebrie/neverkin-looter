import { expect, it } from 'vitest';
import type { ActorDef, Content } from '../sim/content.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { describeGain, findBoss, formatMinutes, nameOpened, nameRift } from './hud.ts';

it('shows times in minutes and seconds', () => {
    expect(formatMinutes(7.9)).toBe('0:07');
    expect(formatMinutes(60)).toBe('1:00');
    expect(formatMinutes(754)).toBe('12:34');
});

it('says how hard a rift is, unless that is as usual', () => {
    const tierOdds = [1, 1, 1, 1, 1] as const;
    const difficulties = {
        mild: { name: 'Mild', text: '', tierOdds },
        grim: { name: 'Grim', text: '', tierOdds },
    };
    expect(nameRift({ difficulties }, { level: 4, difficulty: 'grim' })).toBe('Rift level 4, Grim');
    expect(nameRift({ difficulties }, { level: 4 })).toBe('Rift level 4');
    expect(nameRift({}, {})).toBe('Rift level 1');
    expect(nameRift({}, { level: 4, training: { pens: [] } })).toBe('Training level 4');
});

it('shows the closest living one with a title near enough in the boss bar', () => {
    const monster: ActorDef = {
        team: 'monsters',
        radius: 0.5,
        moveSpeed: 1,
        acceleration: 1,
        maxHealth: 10,
        skills: [],
    };
    const content: Content = {
        room: { width: 100, height: 100 },
        actors: {
            hero: { ...monster, team: 'players' },
            grunt: monster,
            boss: { ...monster, title: 'The Big One' },
        },
        skills: {},
    };
    const world = createWorld(1);
    const add = (kind: string, x: number) => spawnActor(world, content, kind, { x, y: 0 });
    const hero = add('hero', 0);
    const grunt = add('grunt', 1);
    const dead = add('boss', 2);
    dead.health = 0;
    const near = add('boss', 6);
    const further = add('boss', 9);
    const tooFar = add('boss', 30);
    expect(findBoss(content, hero, [hero, grunt, dead, further, near, tooFar])?.id).toBe(near.id);
    expect(findBoss(content, hero, [hero, grunt, dead, tooFar])).toBeUndefined();
});

it('says what the level of a rift does to our experience, if anything', () => {
    const levels = {
        ...{ thresholds: [10, 20, 30], worth: { ordinary: 1, ranks: {} } },
        distance: [0.05, 1],
    };
    const at = (level: number, experience: number) =>
        describeGain({ levels }, { level }, { experience });
    expect(at(1, 0)).toBeUndefined();
    expect(at(2, 0)).toBe('+5% experience');
    expect(at(9, 0)).toBe('+100% experience');
    expect(at(1, 10)).toBe('−5% experience');
    expect(at(1, 20)).toBe('No experience at your level');
    // At the highest level there is none to gain.
    expect(at(1, 30)).toBeUndefined();
    expect(describeGain({}, { level: 2 }, {})).toBeUndefined();
});

it('names all levels that a boss opened', () => {
    expect(nameOpened(4, 4)).toBe('Level 4 is open');
    expect(nameOpened(4, 6)).toBe('Levels 4 to 6 are open');
});
