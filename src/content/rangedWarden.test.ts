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
import { guardiansFury } from './skills/guardiansFury.ts';
import { guardiansFuryVolley } from './skills/guardiansFuryVolley.ts';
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
    ...{ nudge: 0.3, push: 0.4, knock: 1.5 },
};
// Numbers of its own, so that balance changes don't matter here. Nothing is critical, so that hits can be compared.
const content: Content = {
    ...game,
    actors: { ...game.actors, post },
    classes: {
        ...game.classes,
        warden: {
            ...warden,
            skills: ['aerialSlam', 'guardiansFury'],
            stats: { attackDamage: 10, spellPower: 20 },
        },
    },
    skills: {
        ...game.skills,
        ...Object.fromEntries(
            Object.entries(aerialSlam).map(([name, skill]) => [name, { ...skill, values }]),
        ),
        guardiansFury: { ...guardiansFury, values: { damage: 1, edge: 0.5, growth: 10 } },
        guardiansFuryVolley: {
            ...guardiansFuryVolley,
            values: {
                damage: 1,
                shots: 3,
                spread: 20,
                growth: 20,
                width: 0.35,
                edge: 0.5,
                again: 50,
            },
        },
    },
};
const [BUILDER, FURY] = [0, 1];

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
    expect(aerialSlam.aerialSlam.values?.knock).toBeLessThan(burst?.radius ?? 0);
});

describe('Guardian’s Fury', () => {
    it.each([...RANGED, 'ashSpear', 'harbourCutlass'])(
        'goes by how a %s fights',
        async (weapon) => {
            const { give, use } = setUp(weapon, []);
            give('sap', 100);
            const used = findUse(await use(FURY));
            if (RANGED.includes(weapon)) {
                expect(used?.skill).toBe('guardiansFuryVolley');
                expect(used?.fan?.shots).toBe(3);
            } else {
                expect(used?.skill).toBe('guardiansFury');
                expect(used?.fan).toBeUndefined();
            }
        },
    );

    it('fires wider fans of more thorns with each in a row, hardly denser, and never behind her', async () => {
        const fans = [];
        for (const streak of [0, 1, 2, 3, 4, 10, 20, 40, 100]) {
            const { give, use } = setUp('nailGun', []);
            give('sap', 100);
            if (streak > 0) give('fury', streak);
            const { shots, arc } = findUse(await use(FURY))?.fan ?? { shots: 0, arc: 0 };
            fans.push({ streak, shots, degrees: (arc * 180) / Math.PI });
        }
        expect(fans.map(({ shots }) => shots)).toEqual([3, 4, 4, 5, 5, 8, 13, 23, 53]);
        const degrees = fans.map((fan) => Math.round(fan.degrees));
        expect(degrees).toEqual([20, 24, 28, 32, 36, 60, 100, 150, 150]);
        for (const fan of fans.filter(({ streak }) => streak <= 20)) {
            const apart = fan.degrees / (fan.shots - 1);
            expect(apart).toBeGreaterThanOrEqual(8);
            expect(apart).toBeLessThanOrEqual(10);
        }
    });

    it('deals more with thorns that have flown far, as they charge, for whoever has spell power', async () => {
        const hit = async (weapon: string, x: number) => {
            const { posts, give, use } = setUp(weapon, [[x, 0]]);
            give('sap', 100);
            return listHits(await use(FURY), posts[0]!)[0] ?? 0;
        };
        const near = await hit('lightningStaff', 3);
        expect(await hit('lightningStaff', 4.5)).toBeCloseTo(near);
        const far = await hit('lightningStaff', 6.5);
        expect(far).toBeGreaterThan(near * 1.2);
        expect(await hit('lightningStaff', 9)).toBeCloseTo(far);
    });

    it('hits someone with every thorn that reaches them, the first in full and the others for half', async () => {
        const hit = async (x: number, streak: number) => {
            const { posts, give, use } = setUp('nailGun', [[x, 0]]);
            give('sap', 100);
            if (streak > 0) give('fury', streak);
            const [first = 0, ...others] = listHits(await use(FURY), posts[0]!);
            expect(first).toBeGreaterThan(0);
            for (const amount of others) expect(amount / first).toBeCloseTo(0.5);
            return 1 + others.length;
        };
        // Right in front of her, all of a fan.
        expect(await hit(1.1, 0)).toBe(3);
        expect(await hit(1.1, 10)).toBe(8);
        // Further away, only those that go at them.
        expect(await hit(4, 10)).toBe(2);
        expect(await hit(8.5, 0)).toBe(1);
    });

    it('stops every thorn at the first one it meets, and flies on beside them', async () => {
        const count = async (...spots: [number, number, number?][]) => {
            const places = spots.map(([x, y]) => [x, y] as const);
            const { posts, give, use } = setUp('nailGun', places);
            for (const [index, [, , health = 1e9]] of spots.entries())
                posts[index]!.health = health;
            give('sap', 100);
            const events = await use(FURY);
            return posts.map((one) => listHits(events, one).length);
        };
        // Whoever is close to her shields those behind.
        expect(await count([1.1, 0], [3, 0])).toEqual([3, 0]);
        // Unless one thorn is enough for them.
        expect(await count([1.1, 0, 1], [3, 0])).toEqual([1, 2]);
        expect(await count([6, 0], [5, 0.9], [5, 4])).toEqual([1, 1, 0]);
    });

    it('reaches a group on all sides once the fan is wide', async () => {
        const spots = [-50, -25, 0, 25, 50].map((degrees) => {
            const angle = (degrees * Math.PI) / 180;
            return [5 * Math.cos(angle), 5 * Math.sin(angle)] as const;
        });
        const count = async (streak: number) => {
            const { posts, give, use } = setUp('lightningStaff', spots);
            give('sap', 100);
            if (streak > 0) give('fury', streak);
            const events = await use(FURY);
            return posts.filter((one) => listHits(events, one).length > 0).length;
        };
        expect(await count(0)).toBe(1);
        expect(await count(20)).toBe(5);
    });

    it('deals with a thorn what a slash deals, and as much more once it is charged', () => {
        for (const part of ['values', 'adds'] as const)
            expect(guardiansFuryVolley[part]?.damage).toEqual(guardiansFury[part]?.damage);
        expect(guardiansFuryVolley.values?.edge).toEqual(guardiansFury.values?.edge);
    });
});
