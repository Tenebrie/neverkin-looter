import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import type { Content } from '../sim/content.ts';
import { getMaxHealth } from '../sim/actorStats.ts';
import { giveBuff } from '../sim/buffs.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { getClaimedHealth, getResourceMeter, listModifiers } from './buffMeters.ts';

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

it('shows what any class spends, in the colour of what that is, and nothing for those who spend nothing', () => {
    const body = { radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 10, skills: [] };
    const theme = (main: number) => ({ theme: { hot: 0, main, deep: 0 } });
    const model = { name: 'capsule', color: 0x111111, height: 1 } as const;
    const light = { color: 0x222222, intensity: 1, range: 1 };
    const test: Content = {
        room: { width: 10, height: 10 },
        actors: {
            brewer: {
                ...{ ...body, team: 'players' },
                vessel: { style: 'sap', buffs: ['brew'], full: 20 },
            },
            dealer: {
                ...{ ...body, team: 'players', model: { ...model, light } },
                vessel: { style: 'hand', buffs: ['ace', 'king'], full: 4 },
            },
            rat: { ...body, team: 'monsters' },
        },
        skills: {},
        buffs: {
            brew: { maxStacks: 20, ...theme(0x333333) },
            ace: { maxStacks: 4, ...theme(0x444444) },
            king: { maxStacks: 4, ...theme(0x555555) },
        },
    };
    const world = createWorld(1);
    const [brewer, dealer, rat] = ['brewer', 'dealer', 'rat'].map((kind) =>
        spawnActor(world, test, kind, { x: 0, y: 0 }),
    );
    if (!brewer || !dealer || !rat) throw new Error('Nobody there');
    expect(getResourceMeter(test, brewer)).toEqual({ value: 0, color: 0x333333 });
    giveBuff(test, brewer, 'brew', brewer.id, { stacks: 5 });
    expect(getResourceMeter(test, brewer)).toEqual({ value: 0.25, color: 0x333333 });
    giveBuff(test, dealer, 'ace', dealer.id, { stacks: 1 });
    giveBuff(test, dealer, 'king', dealer.id, { stacks: 2 });
    expect(getResourceMeter(test, dealer)).toEqual({ value: 0.75, color: 0x222222 });
    expect(getResourceMeter(test, rat)).toBeUndefined();
});
