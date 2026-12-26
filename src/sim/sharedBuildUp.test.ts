import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { buildUpTo, fillBuildUp, getHarmLeft, giveBuff, isLocked, takeBuff } from './buffs.ts';
import type { Content } from './content.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, spawnActor } from './world.ts';

const theme = { hot: 0, main: 0, deep: 0 };
const content: Content = {
    room: { width: 10, height: 10 },
    actors: {
        rat: {
            team: 'monsters',
            ...{ radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 1000, skills: [] },
        },
    },
    skills: {},
    buffs: {
        warmth: { seconds: 8, maxStacks: 100, theme },
        blaze: { seconds: 2, maxStacks: 1000, stacksEndAlone: true, breaksOutOf: 'warmth' },
        plain: { seconds: 2 },
        cold: { seconds: 8, maxStacks: 100, theme },
        ice: { seconds: 2, builtUpBy: 'cold' },
    },
};
const spawn = () => spawnActor(createWorld(1), content, 'rat', { x: 0, y: 0 });
const [ANN, BEN] = [1, 2];

describe('a buildup that everyone fills', () => {
    it('gathers from each by the part that they filled', () => {
        const rat = spawn();
        const by = (source: number, amount: number, value: number) =>
            fillBuildUp(content, rat, 'warmth', source, { amount, full: { harm: value } });
        expect(by(ANN, 50, 100)).toBeUndefined();
        expect(rat.buffs['warmth']).toMatchObject({ stacks: 50, gathered: { harm: 50 } });
        // Half of 100, and half of 300.
        expect(by(BEN, 50, 300)).toEqual({ harm: 200 });
        expect(rat.buffs).not.toHaveProperty('warmth');
    });

    it('takes from a hit that is too much only what was missing, unless some of it is kept', () => {
        const [lost, half] = [spawn(), spawn()];
        for (const [rat, kept] of [
            [lost, 0],
            [half, 0.5],
        ] as const) {
            fillBuildUp(content, rat, 'warmth', ANN, { amount: 80, full: { harm: 100 } });
            const all = fillBuildUp(content, rat, 'warmth', BEN, {
                amount: 60,
                full: { harm: 200 },
                kept,
            });
            expect(all?.harm).toBeCloseTo(80 + 40);
        }
        expect(lost.buffs).not.toHaveProperty('warmth');
        expect(half.buffs['warmth']).toMatchObject({ stacks: 20, gathered: { harm: 40 } });
    });

    it('gives less once some of it faded, and goes on while it broke out before', () => {
        const rat = spawn();
        fillBuildUp(content, rat, 'warmth', ANN, { amount: 80, full: { harm: 100 } });
        takeBuff(rat, 'warmth', 40);
        expect(rat.buffs['warmth']?.gathered?.['harm']).toBeCloseTo(40);
        giveBuff(content, rat, 'blaze', ANN, { harm: 10 });
        expect(isLocked(content, rat, 'warmth')).toBe(false);
        expect(
            fillBuildUp(content, rat, 'warmth', ANN, { amount: 60, full: { harm: 100 } })?.harm,
        ).toBeCloseTo(100);
    });
});

describe('losing control', () => {
    /** The seconds that it lasts, after hits that each fill so much, with such a power. */
    const freeze = (...hits: readonly (readonly [amount: number, power: number])[]) => {
        const rat = spawn();
        for (const [amount, power] of hits) buildUpTo(content, rat, 'ice', ANN, { amount, power });
        return (rat.buffs['ice']?.ticksLeft ?? 0) / 60;
    };

    it('lasts longer by the part that each hit filled', () => {
        expect(freeze([50, 1])).toBe(0);
        expect(freeze([50, 1], [50, 1])).toBeCloseTo(2);
        expect(freeze([50, 1.5], [50, 1])).toBeCloseTo(2.5);
        expect(freeze([50, 1], [50, 1.5])).toBeCloseTo(2.5);
        // What is too much doesn't count.
        expect(freeze([50, 1], [500, 1.5])).toBeCloseTo(2.5);
        expect(freeze([500, 1.5])).toBeCloseTo(3);
    });
});

describe('what breaks out', () => {
    it('adds up, each takes all of its health, and its kill is for whoever caused it', async () => {
        const world = createWorld(1);
        const simulation = createSimulation(content, world, strictHost);
        const rat = spawnActor(world, content, 'rat', { x: 0, y: 0 });
        const events: SimEvent[] = [];
        const run = async (ticks: number) => {
            for (let i = 0; i < ticks; i++) events.push(...(await simulation.step(new Map())));
        };
        giveBuff(content, rat, 'blaze', ANN, { harm: 100 });
        await run(60);
        giveBuff(content, rat, 'blaze', BEN, { harm: 40 });
        expect(rat.buffs['blaze']?.stacks).toBe(2);
        expect(getHarmLeft(rat.buffs['blaze'])).toBeCloseTo(90, 0);
        await run(61);
        expect(rat.buffs['blaze']?.stacks).toBe(1);
        await run(60);
        expect(rat.buffs).not.toHaveProperty('blaze');
        expect(rat.health).toBeCloseTo(1000 - 140, 0);
    });

    it('needs stacks that end on their own', () => {
        expect(() => giveBuff(content, spawn(), 'plain', ANN, { harm: 5 })).toThrow('plain');
    });
});
