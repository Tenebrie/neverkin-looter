import { expect, it } from 'vitest';
import { buildUpTo, giveBuff, updateBuffs } from './buffs.ts';
import { getComposure } from './composure.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { createWorld, spawnActor } from './world.ts';

const body = {
    team: 'monsters',
    ...{ radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 100, skills: [] },
} as const;
const content: Content = {
    room: { width: 10, height: 10 },
    actors: {
        rat: body,
        ox: { ...body, heavy: true },
        king: { ...body, heavy: true, stats: { fortitude: 1 } },
    },
    skills: {},
    buffs: {
        thrown: { seconds: 1, stuns: true, builtUpBy: 'lifting' },
        lifting: { seconds: 8, maxStacks: 100 },
    },
};
const spawn = (kind: string) => spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
const wait = (actor: ReturnType<typeof spawn>, seconds: number) => {
    for (let tick = 0; tick < seconds * TICK_RATE; tick++) updateBuffs(content, actor);
};
/** How many attempts, two seconds apart, each of the next throws takes. */
function countAttempts(actor: ReturnType<typeof spawn>, throws: number): number[] {
    return Array.from({ length: throws }, () => {
        for (let attempt = 1; attempt < 50; attempt++) {
            giveBuff(content, actor, 'thrown', 1);
            const isThrown = 'thrown' in actor.buffs;
            wait(actor, 2);
            if (isThrown) return attempt;
        }
        throw new Error('It never works');
    });
}

it('throws most at once, and then takes more attempts', () => {
    const [first, ...later] = countAttempts(spawn('rat'), 8);
    expect(first).toBe(1);
    for (const attempts of later) expect([2, 3]).toContain(attempts);
});

it('wears down with someone heavy, later with more fortitude, but never makes it easy', () => {
    const [ox, king] = [countAttempts(spawn('ox'), 6), countAttempts(spawn('king'), 6)];
    expect(ox[0]).toBeGreaterThan(2);
    expect(king[0]).toBeGreaterThan(ox[0] ?? 0);
    expect(king[0]).toBeLessThan(8);
    for (const attempts of [...ox, ...king]) expect(attempts).toBeGreaterThan(1);
});

it('shows every attempt, and lasts as long as ever once it works', () => {
    const ox = spawn('ox');
    let last = 0;
    while (!('thrown' in ox.buffs)) {
        giveBuff(content, ox, 'thrown', 1);
        const stacks = ox.buffs['lifting']?.stacks ?? Infinity;
        expect(stacks).toBeGreaterThan(last);
        last = stacks;
    }
    expect(ox.buffs).not.toHaveProperty('lifting');
    expect(ox.buffs['thrown']?.ticksLeft).toBe(TICK_RATE);
});

it('counts several at once as one', () => {
    const [once, often] = [spawn('rat'), spawn('rat')];
    giveBuff(content, once, 'thrown', 1);
    for (let i = 0; i < 4; i++) giveBuff(content, often, 'thrown', 1);
    expect(often.composure).toEqual(once.composure);
    expect(often.buffs).toEqual(once.buffs);
});

it('goes back to what it was once nobody tries any more', () => {
    for (const kind of ['rat', 'ox']) {
        const actor = spawn(kind);
        const usual = getComposure(content, actor, 'thrown');
        for (let i = 0; i < 4; i++) giveBuff(content, actor, 'thrown', 1);
        wait(actor, 4);
        expect(getComposure(content, actor, 'thrown')).not.toBe(usual);
        wait(actor, 40);
        expect(getComposure(content, actor, 'thrown')).toBe(usual);
        expect(actor).not.toHaveProperty('composure');
    }
});

it('builds up bit by bit from small hits', () => {
    const rat = spawn('rat');
    for (let i = 0; i < 3; i++) buildUpTo(content, rat, 'thrown', 1, 30);
    expect(rat.buffs['lifting']?.stacks).toBe(90);
    buildUpTo(content, rat, 'thrown', 1, 30);
    expect(rat.buffs).toHaveProperty('thrown');
});
