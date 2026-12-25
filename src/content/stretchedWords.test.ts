import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getMaxHealth } from '../sim/actorStats.ts';
import { getArmor } from '../sim/defences.ts';
import { getTargetState } from '../sim/affixes.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Item } from '../sim/items.ts';
import { getAgainstStats, getStats } from '../sim/stats.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

/** By their ids, how much each has rolled. */
type Rolled = Readonly<Record<string, number>>;

/** Someone who wears pieces with these affixes, one on each. */
function wearing(...rolled: Rolled[]) {
    const world = createWorld(1);
    const hero = spawnActor(world, content, 'sentinel', { x: 0, y: 0 }, { body: 'human' });
    const slots = ['torso', 'waist', 'hands'];
    const worn: Record<string, Item> = Object.fromEntries(
        rolled.map((affixes, index) => [
            slots[index] ?? '',
            {
                ...{ id: 100 + index, kind: 'quiltedVest', level: 1 },
                affixes: Object.entries(affixes).map(([id, value]) => ({ id, value })),
            },
        ]),
    );
    hero.inventory = { bag: [], worn };
    return { world, hero };
}

describe('words that affixes stretch', () => {
    it('have low health begin earlier with a Delicate Frame, of which the best counts', () => {
        const mightAt = (share: number, ...more: Rolled[]) => {
            const { hero } = wearing({ ofTheCorneredRat: 10 }, ...more);
            hero.health = getMaxHealth(content, hero) * share;
            return Number(getStats(content, hero).might);
        };
        expect([0.4, 0.3].map((share) => mightAt(share))).toEqual([0, 10]);
        expect([0.55, 0.45].map((share) => mightAt(share, { ofDelicateFrame: 15 }))).toEqual([
            0, 10,
        ]);
        const both = [{ ofDelicateFrame: 15 }, { ofDelicateFrame: 20 }];
        expect([0.6, 0.52].map((share) => mightAt(share, ...both))).toEqual([0, 10]);
    });

    it('have full health forgive a scratch with Slow Uptake', () => {
        const mightAt = (share: number, ...more: Rolled[]) => {
            const { hero } = wearing({ ofTheEarlyBird: 10 }, ...more);
            hero.health = getMaxHealth(content, hero) * share;
            return Number(getStats(content, hero).might);
        };
        expect([1, 0.97].map((share) => mightAt(share))).toEqual([10, 0]);
        expect([0.97, 0.93].map((share) => mightAt(share, { ofSlowUptake: 5 }))).toEqual([10, 0]);
    });

    it('let hares stand still for a while longer than they do, and each adds to it', async () => {
        const armorAfter = async (seconds: number, ...more: Rolled[]) => {
            const { world, hero } = wearing({ ofPlanting: 8 }, ...more);
            const simulation = createSimulation(content, world, strictHost);
            const go = async (x: number, ticks: number) => {
                const input = { move: { x, y: 0 }, aim: { x: 5, y: 0 } };
                for (let tick = 0; tick < ticks; tick++)
                    await simulation.step(new Map([[hero.id, input]]));
            };
            const [bare] = [getStats(content, hero).armor];
            await go(0, 90);
            const planted = getStats(content, hero).armor;
            expect(planted).toBeGreaterThan(bare);
            await go(1, Math.round(seconds * 60));
            return getStats(content, hero).armor === planted;
        };
        expect(await armorAfter(0.1)).toBe(false);
        expect(await armorAfter(0.9, { ofTheLateHare: 10 })).toBe(true);
        expect(await armorAfter(1.2, { ofTheLateHare: 10 })).toBe(false);
        expect(await armorAfter(1.8, { ofTheLateHare: 10 }, { ofTheLateHare: 10 })).toBe(true);
    });

    it('add up for what is recent', () => {
        const { hero } = wearing({ ofTemporalDilation: 5 }, { ofTemporalDilation: 10 });
        expect(getStats(content, hero).recentlyLonger).toBeCloseTo(1.5);
    });
});

describe('affixes against a status', () => {
    it('count for hits on enemies that have it, and for hits from them', () => {
        const { world, hero } = wearing({ armorAgainstBurning: 8, mightAgainstFrozen: 20 });
        const rat = spawnActor(world, content, 'runt', { x: 1, y: 0 });
        const usual = getStats(content, hero);
        const against = () =>
            getAgainstStats(content, hero, usual, () => getTargetState(content, rat)) ?? usual;
        const own = getArmor(content, hero);
        expect(getArmor(content, hero, against())).toBe(own);
        rat.buffs = { burning: { stacks: 1, ticksLeft: 60, source: hero.id } };
        expect(getArmor(content, hero, against())).toBe(own + 8);
        expect(against().might).toBe(usual.might);
        rat.buffs = { frozen: { stacks: 1, ticksLeft: 60, source: hero.id } };
        expect(Number(against().might)).toBe(20);
    });
});
