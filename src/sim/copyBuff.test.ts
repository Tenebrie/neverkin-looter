import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { BuffDef } from './buffs.ts';
import { copyBuff, getHarmLeft, giveBuff } from './buffs.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import { asItIs } from './healing.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, spawnActor } from './world.ts';

const body: ActorDef = {
    ...{ team: 'monsters', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 1000 },
    skills: [],
};
const buffs: Record<string, BuffDef> = {
    fever: { seconds: 4, maxStacks: 100, stacksEndAlone: true },
    mending: { seconds: 4 },
    briars: { seconds: 4 },
    tired: { seconds: 4, maxStacks: 10 },
    leashed: { seconds: 4, tether: 3 },
    hexed: { seconds: 4, secondsOnPlayers: 1 },
    full: { seconds: 4, maxStacks: 100 },
    asleep: { seconds: 2, stuns: true, builtUpBy: 'drowsy' },
    drowsy: { seconds: 4, maxStacks: 100 },
};
const spread: SkillDef = {
    ...{ windup: 0, recovery: 0.1, moveFactor: 0, area: { range: 9, arc: Math.PI * 2 } },
    execute(ctx) {
        const all = ctx.targets();
        for (const from of all)
            for (const to of all)
                for (const name of Object.keys(from.buffs)) ctx.copyBuff(from, to, name);
    },
};
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: { ...body, team: 'players', skills: ['spread'] },
        rat: body,
        tough: { ...body, heavy: true },
    },
    skills: { spread },
    buffs,
};

const setup = (...kinds: string[]) => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const [first, second, ...rest] = kinds.map((kind, x) =>
        spawnActor(world, content, kind, { x, y: 0 }),
    );
    if (!first || !second) throw new Error('Too few');
    const run = async (seconds: number) => {
        for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) await simulation.step(new Map());
    };
    return { world, simulation, first, second, rest, run };
};
const giver = 77;

describe('a copied buff', () => {
    it('does the harm that was left of it, for whoever gave it, and ends as soon', async () => {
        const { first, second, run } = setup('rat', 'rat');
        giveBuff(content, first, 'fever', giver, { harm: 400 });
        await run(1);
        copyBuff(content, first, second, 'fever');
        expect(second.buffs.fever?.parts?.[0]?.harm?.source).toBe(giver);
        expect(getHarmLeft(second.buffs.fever)).toBeCloseTo(300);
        expect(second.buffs.fever?.ticksLeft).toBe(first.buffs.fever?.ticksLeft);
        await run(3.1);
        expect(1000 - second.health).toBeCloseTo(300);
        expect(second.buffs).toEqual({});
    });

    it('leaves the worse of the two, however often it is copied and in whichever order', () => {
        const { first, second } = setup('rat', 'rat');
        for (const harm of [400, 100]) giveBuff(content, first, 'fever', giver, { harm });
        for (const harm of [200, 200, 40]) giveBuff(content, second, 'fever', 78, { harm });
        for (let i = 0; i < 3; i++) {
            copyBuff(content, first, second, 'fever');
            copyBuff(content, second, first, 'fever');
        }
        for (const { buffs: has } of [first, second]) {
            expect(has.fever?.stacks).toBe(3);
            expect(getHarmLeft(has.fever)).toBeCloseTo(400 + 200 + 40);
        }
    });

    it('takes along healing, thorns and what a buildup has gathered, once', () => {
        const { first, second } = setup('rat', 'rat');
        giveBuff(content, first, 'mending', giver, { healing: asItIs(60) });
        giveBuff(content, first, 'briars', giver, { thorns: 5 });
        giveBuff(content, first, 'full', giver, { stacks: 40, gathered: { harm: 8 } });
        giveBuff(content, second, 'full', 78, { stacks: 20, gathered: { harm: 1 } });
        for (let i = 0; i < 2; i++)
            for (const name of ['mending', 'briars', 'full'])
                copyBuff(content, first, second, name);
        expect(second.buffs.mending?.healing).toBe(60);
        expect(second.buffs.briars?.lent?.[giver]?.thorns).toBe(5);
        expect(second.buffs.full).toMatchObject({ stacks: 40, gathered: { harm: 1 + 4 } });
    });

    it('lasts no longer than on whoever had it, nor than it can on someone else', async () => {
        const { first, second, rest, run } = setup('rat', 'rat', 'hero');
        const [hero] = rest;
        if (!hero) throw new Error('No hero');
        for (const name of ['tired', 'hexed']) giveBuff(content, first, name, giver);
        await run(1);
        for (const to of [second, hero])
            for (const name of ['tired', 'hexed']) copyBuff(content, first, to, name);
        expect(second.buffs.tired).toEqual(first.buffs.tired);
        expect(second.buffs.hexed?.ticksLeft).toBe(3 * TICK_RATE);
        expect(hero.buffs.hexed?.ticksLeft).toBe(TICK_RATE);
    });

    it('knows where its new owner got it', () => {
        const { first, second } = setup('rat', 'rat');
        giveBuff(content, first, 'leashed', giver);
        copyBuff(content, first, second, 'leashed');
        expect(second.buffs.leashed?.from).toEqual(second.position);
    });

    it('never takes away from what someone has', () => {
        const { first, second } = setup('rat', 'rat');
        giveBuff(content, first, 'tired', giver, { stacks: 2 });
        giveBuff(content, second, 'tired', 78, { stacks: 5 });
        const before = second.buffs;
        copyBuff(content, first, second, 'tired');
        copyBuff(content, first, second, 'mending');
        expect(second.buffs).toBe(before);
    });

    it('does not get past composure', () => {
        const { first, second } = setup('rat', 'tough');
        giveBuff(content, first, 'drowsy', giver, { stacks: 60 });
        copyBuff(content, first, second, 'drowsy');
        expect(second.buffs.drowsy?.stacks).toBeGreaterThan(0);
        expect(second.buffs.drowsy?.stacks).toBeLessThan(60);
    });

    it('comes from skills as well', async () => {
        const { simulation, first: hero, second, rest } = setup('hero', 'rat', 'rat');
        giveBuff(content, second, 'fever', giver, { harm: 400 });
        const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 }, skill: 0 };
        await simulation.step(new Map([[hero.id, input]]));
        await simulation.step(new Map());
        const [had, got] = [second, rest[0]].map((one) => getHarmLeft(one?.buffs.fever));
        expect(got).toBeGreaterThan(300);
        expect(got).toBeCloseTo(had ?? 0);
    });
});
