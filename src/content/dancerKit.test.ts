import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { getSkillChoice, placeSkill } from '../sim/skillChoice.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { ActorInput, SkillSlot, Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { RIBBONS } from './ribbons.ts';
import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';

const STILL = { x: 0, y: 0 };

/** A Dancer with every skill open, and enemies who only stand there. She has `skill` on her right button. */
function setUp(skill: string, spots: readonly (readonly [number, number])[]) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const dancer = spawnActor(world, content, 'dancer', STILL);
    dancer.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    dancer.chosenSkills = placeSkill(getSkillChoice(content, dancer), skill, 'secondary');
    const enemies = spots.map(([x, y]) => {
        const enemy = spawnActor(world, content, 'targetDummy', { x, y });
        enemy.asleep = true;
        return enemy;
    });
    const events: SimEvent[] = [];
    const run = async (seconds: number, input: Partial<ActorInput> = {}) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            const turn = { move: STILL, aim: { x: 6, y: 0 }, ...input };
            events.push(...(await simulation.step(new Map([[dancer.id, turn]]))));
        }
    };
    const use = async (input: Partial<ActorInput> = {}, slot: SkillSlot = 'secondary') => {
        await run(1 / 60, { ...input, skill: slot });
        await run(0.6, input);
    };
    /** Sends a ribbon to someone, or to a spot. */
    const send = (to: { id: number } | Vec2) => {
        world.ties = [
            ...(world.ties ?? []),
            {
                ...{ id: world.nextId++, kind: 'id' in to ? 'held' : 'laid', owner: dancer.id },
                ...{ from: { actor: dancer.id }, to: 'id' in to ? { actor: to.id } : { spot: to } },
                ...{ since: world.tick, until: world.tick + 6000 },
            },
        ];
    };
    const out = () => (world.ties ?? []).length;
    const lost = () =>
        enemies.map(({ id }) =>
            events.reduce(
                (sum, event) =>
                    event.type === 'hit' && event.target === id ? sum + event.amount : sum,
                0,
            ),
        );
    return { world, dancer, enemies, events, run, use, send, out, lost };
}

describe('Heartstrings', () => {
    it('pulls home the ribbon closest to the cursor, and cuts all on its way', async () => {
        const { world, enemies, events, run, use, send } = setUp('heartstrings', [
            [5, 0],
            [2.5, 0],
            [0, 5],
        ]);
        send(enemies[2]!);
        send(enemies[0]!);
        await run(0.1);
        await use({ aim: { x: 5, y: 0 } });
        // What the ribbon did, without the needle that pulled it.
        const [held = 0, between = 0, other = 0] = enemies.map(({ id }) =>
            events.reduce((sum, event) => {
                const isCut = event.type === 'hit' && event.unforeseen && event.target === id;
                return isCut ? sum + event.amount : sum;
            }, 0),
        );
        expect(between).toBeGreaterThan(0);
        expect(held).toBeGreaterThan(between);
        expect(other).toBe(0);
        expect(world.ties).toMatchObject([{ to: { actor: enemies[2]!.id } }]);
    });

    it('costs a ribbon, so it does nothing with all of them on', async () => {
        const { events, use, lost } = setUp('heartstrings', [[3, 0]]);
        await use();
        expect(lost()).toEqual([0]);
        expect(events.filter(({ type }) => type === 'skill')).toEqual([]);
    });

    it('uses up all of them when held, one at a time', async () => {
        const { enemies, run, send, out, dancer } = setUp('heartstrings', [[3, 0]]);
        for (let i = 0; i < RIBBONS; i++) send(enemies[0]!);
        await run(0.1);
        const seen: number[] = [];
        for (let i = 0; i < 180; i++) {
            await run(1 / 60, { skill: 'secondary' });
            if (seen.at(-1) !== out()) seen.push(out());
        }
        expect(seen).toEqual([6, 5, 4, 3, 2, 1, 0]);
        expect(dancer.buffs['dressed']?.stacks).toBe(RIBBONS);
    });

    it('lets go of a partner last', async () => {
        const { world, enemies, run, use, send } = setUp('heartstrings', [[5, 0]]);
        await run(1 / 60, { skill: 2, aim: { x: 2, y: 0 } });
        await run(0.5);
        send(enemies[0]!);
        await run(0.1);
        await use({ aim: { x: 2, y: 0 } });
        expect(world.ties).toMatchObject([{ kind: 'waltz' }]);
        await use();
        expect(world.ties).toEqual([]);
    });
});

describe('Fan Dance', () => {
    const fan = async (ribbonsOut: number) => {
        const { run, use, send, out, lost } = setUp('fanDance', [
            [3, 0],
            [-3, 0],
        ]);
        for (let i = 0; i < ribbonsOut; i++) send({ x: 0, y: 6 });
        await run(0.1);
        await use();
        expect(out()).toBe(ribbonsOut - 1);
        return lost();
    };

    it('hits harder the more of her dress she wears, and only in front of her', async () => {
        const [[full = 0, behind], [bare = 0]] = [await fan(1), await fan(RIBBONS)];
        expect(bare).toBeGreaterThan(0);
        expect(full).toBeGreaterThan(bare * 1.3);
        expect(behind).toBe(0);
    });
});

describe('Chassé', () => {
    it('carries her where she moves, whatever she aims at', async () => {
        const { dancer, run } = setUp('chasse', []);
        await run(0.55, { skill: 'secondary', move: { x: 0, y: 1 } });
        expect(dancer.position.y).toBeGreaterThan(1.8);
        expect(Math.abs(dancer.position.x)).toBeLessThan(0.3);
    });

    it('ties a ribbon with every other step that hits', async () => {
        const { dancer, run, out } = setUp('chasse', [[2, 0]]);
        const seen: number[] = [];
        for (let step = 0; step < 4; step++) {
            const before = dancer.cooldowns;
            expect(before).toBeDefined();
            // Until the next step, without going anywhere.
            for (let tick = 0; tick < 27; tick++) {
                dancer.position = { ...STILL };
                await run(1 / 60, tick === 0 ? { skill: 'secondary' } : {});
            }
            for (; dancer.action;) await run(1 / 60);
            seen.push(out());
        }
        expect(seen).toEqual([0, 1, 1, 2]);
    });
});

describe('Costume Change', () => {
    it('heals for every ribbon that comes home, and rids her of conditions', async () => {
        const { world, dancer, run, use, send, out } = setUp('costumeChange', []);
        const friend = spawnActor(world, content, 'hexdealer', { x: 3, y: 0 });
        const far = spawnActor(world, content, 'hexdealer', { x: 20, y: 0 });
        for (const one of [dancer, friend, far]) one.health = 20;
        for (let i = 0; i < 4; i++) send({ x: 0, y: 6 });
        giveBuff(content, dancer, 'slowed', dancer.id);
        await run(0.1);
        await use();
        expect(out()).toBe(0);
        expect(dancer.buffs['slowed']).toBeUndefined();
        expect(dancer.health).toBeGreaterThanOrEqual(20 + 4 * 6);
        expect(friend.health).toBeGreaterThanOrEqual(20 + 4 * 6);
        expect(far.health).toBeLessThan(30);
    });

    it('puts on the other of two dresses each time', async () => {
        const { dancer, run, use, send } = setUp('costumeChange', []);
        const wears = [];
        for (let i = 0; i < 3; i++) {
            send({ x: 0, y: 6 });
            await run(0.1);
            await use();
            wears.push('secondDress' in dancer.buffs);
            await run(17);
        }
        expect(wears).toEqual([true, false, true]);
    });
});

describe('Pas de Deux', () => {
    it('heals both partners while their ribbon cuts someone', async () => {
        const { world, dancer, run } = setUp('heartstrings', [[2, 0]]);
        const friend = spawnActor(world, content, 'hexdealer', { x: 4, y: 0 });
        for (const one of [dancer, friend]) one.health = 20;
        await run(1 / 60, { skill: 2, aim: { x: 4, y: 0 } });
        await run(3);
        for (const one of [dancer, friend]) expect(one.health).toBeGreaterThan(26);
    });
});
