import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content } from '../sim/api.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { EventOf, SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content as game } from './gameContent.ts';
import { aerialSlam } from './skills/aerialSlam.ts';
import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';

const RANGED = ['nailGun', 'flarePistol', 'shelfDefense', 'lightningStaff'];

/** Stands still and takes everything, but can be pushed. */
const post: ActorDef = {
    ...{ radius: 0.45, moveSpeed: 0, acceleration: 1, maxHealth: 1e9 },
    ...{ team: 'monsters', skills: [] },
};
const { warden } = game.classes;
const values = {
    ...{ damage: 1, sap: 5, heavySap: 10, beside: 0.5, radius: 1.2 },
    push: 1.5,
};
// Numbers of its own, so that balance changes don't matter here. Nothing is critical, so that hits can be compared.
const content: Content = {
    ...game,
    actors: { ...game.actors, post },
    classes: {
        ...game.classes,
        warden: {
            ...warden,
            skills: ['aerialSlam'],
            stats: { attackDamage: 10, spellPower: 20 },
        },
    },
    skills: {
        ...game.skills,
        ...Object.fromEntries(
            Object.entries(aerialSlam).map(([name, skill]) => [name, { ...skill, values }]),
        ),
    },
};
const BUILDER = 0;

function setUp(weapon: string, spots: readonly (readonly [number, number])[]) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'warden', { x: 0, y: 0 });
    briar.experience = getExperienceAt(game.levels, SKILLED_LEVEL);
    const [mainHand, offHand] = [900, 901].map((id) => ({ id, kind: weapon }));
    briar.inventory = { bag: [], worn: { mainHand: mainHand!, offHand: offHand! } };
    const posts = spots.map(([x, y]) => spawnActor(world, content, 'post', { x, y }));
    const give = (buff: string, stacks: number) =>
        giveBuff(content, briar, buff, briar.id, { stacks });
    /** Uses a skill once, and returns what happened until all of it had landed. */
    const use = async (slot: SkillSlot): Promise<SimEvent[]> => {
        const events: SimEvent[] = [];
        for (let tick = 0; tick < 60; tick++) {
            const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };
            const asked = tick === 0 ? { ...input, skill: slot } : input;
            events.push(...(await simulation.step(new Map([[briar.id, asked]]))));
        }
        return events;
    };
    return { briar, posts, give, use };
}

const listHits = (events: readonly SimEvent[], { id }: { id: number }) =>
    events.flatMap((event) =>
        event.type === 'hit' && event.target === id && !event.cause ? [event.amount] : [],
    );
const findUse = (events: readonly SimEvent[]) =>
    events.find((event): event is EventOf<'skill'> => event.type === 'skill');

describe.each(RANGED)('a shot of Aerial Volley with a %s', (weapon) => {
    it('hits the one aimed at as before, and those close by for less', async () => {
        const { posts, use } = setUp(weapon, [
            [4, 0],
            [4.6, 1.1],
            [4, 2.5],
        ]);
        const events = await use(BUILDER);
        const [aimedAt, beside, away] = posts.map((one) => listHits(events, one));
        expect(aimedAt).toHaveLength(1);
        expect(beside).toHaveLength(1);
        expect(beside?.[0]).toBeCloseTo((aimedAt?.[0] ?? 0) / 2);
        expect(away).toEqual([]);

        const alone = setUp(weapon, [[4, 0]]);
        const hits = listHits(await alone.use(BUILDER), alone.posts[0]!);
        expect(hits).toEqual(aimedAt);
    });

    it('brings as much sap from a crowd as from one', async () => {
        const gain = async (count: number) => {
            const spots = Array.from({ length: count }, (_, at) => [4, at * 0.2] as const);
            const { briar, use } = setUp(weapon, spots);
            await use(BUILDER);
            return briar.buffs.sap?.stacks ?? 0;
        };
        const one = await gain(1);
        expect(one).toBeGreaterThanOrEqual(5);
        expect(await gain(8)).toBe(one);
    });
});

it('goes off only where a shot hits someone', async () => {
    const { use } = setUp('nailGun', [[4, 3]]);
    expect((await use(BUILDER)).some(({ type }) => type === 'explosion')).toBe(false);
});

it('pushes with the third shot as far as it says', async () => {
    const { posts, give, use } = setUp('nailGun', [[4, 0]]);
    give('rhythm', 2);
    expect(findUse(await use(BUILDER))?.skill).toBe('aerialSlamHandgunHeavy');
    expect(posts[0]?.position.x).toBeCloseTo(5.5, 1);
});

it.each(RANGED)('pushes nobody out of its own burst with a %s', async (weapon) => {
    const { give, use } = setUp(weapon, [[4, 0]]);
    give('rhythm', 2);
    const burst = (await use(BUILDER)).find((event) => event.type === 'explosion');
    expect(aerialSlam.aerialSlam.values?.push).toBeLessThan(burst?.radius ?? 0);
});
