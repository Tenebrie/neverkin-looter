import { expect, it } from 'vitest';
import { getBuffMeter } from '../client/buffMeters.ts';
import { buildUpTo, isLocked, updateBuffs } from './buffs.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { createWorld, spawnActor } from './world.ts';

const theme = { hot: 0xffffff, main: 0x808080, deep: 0 };
const content: Content = {
    room: { width: 10, height: 10 },
    actors: {
        rat: {
            team: 'monsters',
            ...{ radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 100, skills: [] },
        },
    },
    skills: {},
    buffs: {
        thrown: { seconds: 2, stuns: true, builtUpBy: 'lifting' },
        lifting: { seconds: 1, maxStacks: 100, theme, vfx: { meter: true } },
        frosty: { seconds: 5, maxStacks: 100, theme, vfx: { meter: true } },
    },
};
const spawn = () => spawnActor(createWorld(1), content, 'rat', { x: 0, y: 0 });
const wait = (actor: ReturnType<typeof spawn>, seconds: number) => {
    for (let tick = 0; tick < seconds * TICK_RATE; tick++) updateBuffs(content, actor);
};

it('loses what is too much, unless some of it is kept', () => {
    const [lost, half] = [spawn(), spawn()];
    buildUpTo(content, lost, 'thrown', 1, { amount: 160 });
    expect(lost.buffs).toHaveProperty('thrown');
    expect(lost.buffs).not.toHaveProperty('lifting');
    buildUpTo(content, half, 'thrown', 1, { amount: 160, kept: 0.5 });
    expect(half.buffs).toHaveProperty('thrown');
    expect(half.buffs['lifting']?.stacks).toBe(30);
});

it('locks what is kept until the effect is over: it neither grows nor runs out', () => {
    const rat = spawn();
    buildUpTo(content, rat, 'thrown', 1, { amount: 160, kept: 0.5 });
    expect(isLocked(content, rat, 'lifting')).toBe(true);
    buildUpTo(content, rat, 'thrown', 1, { amount: 50, kept: 0.5 });
    // Longer than it would last by itself.
    wait(rat, 1.9);
    expect(rat.buffs['lifting']?.stacks).toBe(30);
    wait(rat, 0.2);
    expect(rat.buffs).not.toHaveProperty('thrown');
    expect(isLocked(content, rat, 'lifting')).toBe(false);
    buildUpTo(content, rat, 'thrown', 1, { amount: 10 });
    expect(rat.buffs['lifting']?.stacks).toBeGreaterThan(30);
    wait(rat, 1.1);
    expect(rat.buffs).not.toHaveProperty('lifting');
});

it('never keeps enough to fill it again by itself, however strong the hit', () => {
    const rat = spawn();
    buildUpTo(content, rat, 'thrown', 1, { amount: 5000, kept: 1 });
    expect(rat.buffs['lifting']?.stacks).toBe(99);
    wait(rat, 2.5);
    expect(rat.buffs).not.toHaveProperty('thrown');
});

it('shows a locked one under the health bar only if nothing else builds up, and dimmer', () => {
    const rat = spawn();
    buildUpTo(content, rat, 'thrown', 1, { amount: 180, kept: 1 });
    const locked = getBuffMeter(content, rat);
    expect(locked?.value).toBeCloseTo(0.8);
    expect(locked?.color).toBeLessThan(theme.main);
    rat.buffs = { ...rat.buffs, frosty: { stacks: 10, ticksLeft: 60, source: 1 } };
    expect(getBuffMeter(content, rat)).toEqual({ value: 0.1, color: theme.main });
});
