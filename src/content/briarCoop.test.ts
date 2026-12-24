import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { Content } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { ActorInput, SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content as game } from './gameContent.ts';

/** The game, with an affix that makes half of what a weapon deals heal. */
const content: Content = {
    ...game,
    affixes: { ...game.affixes, lively: { ...game.affixes.searing, types: () => ({ life: 0.5 }) } },
};

function setUp() {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const events: SimEvent[] = [];
    const addBriar = (x: number, y: number, weapon = 'ashSpear', isHealing = false) => {
        const briar = spawnActor(world, content, 'sentinel', { x, y });
        briar.experience = getExperienceAt(game.levels, 5);
        const affixes = isHealing ? [{ id: 'lively', value: 50 }] : [];
        const item = { id: 900 + briar.id, kind: weapon, affixes };
        briar.inventory = { bag: [], worn: { mainHand: item, offHand: item } };
        briar.health = 1e6;
        giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
        return briar;
    };
    const add = (kind: string, x: number, y = 0, health = 1e5) => {
        const actor = spawnActor(world, content, kind, { x, y });
        actor.health = health;
        return actor;
    };
    const run = async (seconds: number, inputs: Record<number, Partial<ActorInput>> = {}) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            const all = Object.entries(inputs).map(
                ([id, input]) =>
                    [Number(id), { move: { x: 0, y: 0 }, aim: { x: 7, y: 0 }, ...input }] as const,
            );
            events.push(...(await simulation.step(new Map(all))));
        }
    };
    return { world, simulation, events, addBriar, add, run };
}
const slotOf = (skill: string): SkillSlot =>
    (game.classes.sentinel.skills as readonly string[]).indexOf(skill);
const healed = (events: SimEvent[], id: number) =>
    events.reduce((sum, e) => (e.type === 'heal' && e.target === id ? sum + e.amount : sum), 0);

it('answers each hit with the thorns of both Briars where their Nature Reserves overlap', async () => {
    const { events, addBriar, add, run } = setUp();
    const [one, other] = [addBriar(-1, 3), addBriar(-1, -3)];
    const friend = add('hexdealer', 6, 0, 1e6);
    const grunt = add('grunt', 7);
    const skill = slotOf('natureReserve');
    await run(1 / 60, { [one.id]: { skill }, [other.id]: { skill } });
    await run(1, { [one.id]: {}, [other.id]: {} });
    const from = events.length;
    await run(5);
    const hits = events.slice(from).filter((event) => event.type === 'hit');
    const onFriend = hits.filter(({ target }) => target === friend.id).length;
    const answers = (id: number) =>
        hits.filter(({ source, target }) => source === id && target === grunt.id).length;
    expect(onFriend).toBeGreaterThan(1);
    expect([answers(one.id), answers(other.id)]).toEqual([onFriend, onFriend]);
});

it('keeps answering for a Nature Reserve whose owner left the game', async () => {
    const { simulation, events, addBriar, add, run } = setUp();
    const briar = addBriar(-1, 3);
    const friend = add('hexdealer', 6, 0, 1e6);
    const grunt = add('grunt', 7);
    await run(1 / 60, { [briar.id]: { skill: slotOf('natureReserve') } });
    await run(1, { [briar.id]: {} });
    simulation.removeActor(briar.id);
    const from = events.length;
    await run(5);
    const hits = events.slice(from).filter((event) => event.type === 'hit');
    expect(hits.some(({ target }) => target === friend.id)).toBe(true);
    expect(grunt.buffs).toHaveProperty('trespassing');
    expect(hits.some(({ target }) => target === grunt.id)).toBe(true);
});

it('keeps answering for a Nature Reserve whose owner died', async () => {
    const { events, addBriar, add, run } = setUp();
    const briar = addBriar(-1, 3);
    add('hexdealer', 6, 0, 1e6);
    const grunt = add('grunt', 7);
    await run(1 / 60, { [briar.id]: { skill: slotOf('natureReserve') } });
    await run(1, { [briar.id]: {} });
    giveBuff(content, briar, 'wounded', grunt.id, { stacks: 1e6 });
    briar.health = 0.001;
    await run(0.5);
    expect(events.some((e) => e.type === 'death' && e.actor === briar.id)).toBe(true);
    const from = events.length;
    await run(1.4);
    expect(events.slice(from).some((e) => e.type === 'hit' && e.target === grunt.id)).toBe(true);
});

it.each([1, 3])('heals the ally it is aimed at with shot %s of Aerial Volley', async (shot) => {
    const { events, addBriar, add, run } = setUp();
    const briar = addBriar(0, 0, 'lightningStaff', true);
    const friend = add('practiceFriend', 4, 0, 50);
    if (shot === 3) giveBuff(content, briar, 'rhythm', briar.id, { stacks: 2 });
    const input = { ally: friend.id, aim: { x: 4, y: 0 } };
    await run(1 / 60, { [briar.id]: { ...input, skill: 0 } });
    await run(1.2, { [briar.id]: input });
    const skill = shot === 3 ? 'aerialVolleyFinish' : 'aerialVolley';
    expect(events.some((e) => e.type === 'skill' && e.skill === skill)).toBe(true);
    expect(healed(events, friend.id)).toBeGreaterThan(0);
});

it('boops only one ally with a weapon that heals, as it does with enemies', async () => {
    const { events, addBriar, add, run } = setUp();
    const briar = addBriar(0, 0, 'ashSpear', true);
    const friends = [add('practiceFriend', 1.8, 0.6, 50), add('practiceFriend', 1.8, -0.6, 50)];
    const input = { ally: friends[0]!.id, aim: { x: 1.8, y: 0.6 } };
    await run(1 / 60, { [briar.id]: { ...input, skill: slotOf('hoofboop') } });
    await run(0.5, { [briar.id]: input });
    expect(friends.filter(({ id }) => healed(events, id) > 0)).toHaveLength(1);
});

it('heals an ally at the far edge of a slash for more, as it cuts an enemy there deeper', async () => {
    const heal = async (x: number) => {
        const { events, addBriar, add, run } = setUp();
        const briar = addBriar(0, 0, 'ashSpear', true);
        const friend = add('practiceFriend', x, 0, 30);
        await run(1 / 60, { [briar.id]: { skill: slotOf('guardiansFury') } });
        await run(0.3, { [briar.id]: {} });
        return healed(events, friend.id);
    };
    const near = await heal(1.3);
    expect(near).toBeGreaterThan(0);
    expect(await heal(3.4)).toBeGreaterThan(near * 1.2);
});

it('counts several throws at once as one, for how long the next one lasts', () => {
    const { addBriar, add } = setUp();
    const briar = addBriar(0, 0);
    const [once, often] = [add('grunt', 3), add('grunt', 4)];
    giveBuff(content, once, 'airborne', briar.id);
    for (let i = 0; i < 4; i++) giveBuff(content, often, 'airborne', briar.id);
    expect(often.composure).toEqual(once.composure);
});
