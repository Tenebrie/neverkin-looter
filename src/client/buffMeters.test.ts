import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { getMaxHealth } from '../sim/actorStats.ts';
import { giveBuff } from '../sim/buffs.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { getClaimedHealth, listModifiers } from './buffMeters.ts';

it('knows how much of someone’s full health is poisoned, up to all of it, and nothing of the dead', () => {
    const world = createWorld(1);
    const rat = spawnActor(world, content, 'grunt', { x: 0, y: 0 });
    expect(getClaimedHealth(content, rat)).toBe(0);
    const perPoint = 1 / (content.buffs.poisoned.vfx?.claims ?? 1);
    giveBuff(content, rat, 'poisoned', rat.id, {
        stacks: Math.round((getMaxHealth(content, rat) / 2) * perPoint),
    });
    expect(getClaimedHealth(content, rat)).toBeCloseTo(0.5, 1);
    giveBuff(content, rat, 'poisoned', rat.id, { stacks: 1e5 });
    expect(getClaimedHealth(content, rat)).toBe(1);
    rat.health = 0;
    expect(getClaimedHealth(content, rat)).toBe(0);
});

it('counts poison among what was done to someone, not among what makes them special', () => {
    const world = createWorld(1);
    const grunt = spawnActor(world, content, 'grunt', { x: 0, y: 0 });
    giveBuff(content, grunt, 'volatile', grunt.id);
    giveBuff(content, grunt, 'poisoned', grunt.id, { stacks: 50 });
    expect(listModifiers(content, grunt)).toEqual([content.buffs.volatile.name]);
});
