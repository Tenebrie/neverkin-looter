import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { controlActor } from '../sim/control.ts';
import type { SimEvent } from '../sim/events.ts';
import { createGroundSource } from '../sim/ground.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { getSkillChoice, placeSkill } from '../sim/skillChoice.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor, ActorInput, Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';

const STILL = { x: 0, y: 0 };

/** A Dancer with every skill open and `skill` on her right button, among enemies who only stand there. */
function setUp(
    skill: string,
    spots: readonly (readonly [number, number])[] = [],
    kind = 'targetDummy',
) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const dancer = spawnActor(world, content, 'dancer', STILL);
    dancer.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    dancer.chosenSkills = placeSkill(getSkillChoice(content, dancer), skill, 'secondary');
    const enemies = spots.map(([x, y]) => {
        const enemy = spawnActor(world, content, kind, { x, y });
        enemy.health = 1e5;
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
    const use = async (input: Partial<ActorInput> = {}) => {
        await run(1 / 60, { ...input, skill: 'secondary' });
        await run(0.7, input);
    };
    const tie = (kind: string, from: { id: number }, to: { id: number } | Vec2, seconds = 100) => {
        world.ties = [
            ...(world.ties ?? []),
            {
                ...{ id: world.nextId++, kind, owner: dancer.id, from: { actor: from.id } },
                to: 'id' in to ? { actor: to.id } : { spot: to },
                ...{ since: world.tick, until: world.tick + Math.round(seconds * 60) },
            },
        ];
    };
    const hitsOn = ({ id }: Actor) =>
        events.flatMap((event) =>
            event.type === 'hit' && event.target === id && !event.cause ? [event.amount] : [],
        );
    const sum = (one: Actor) => hitsOn(one).reduce((all, amount) => all + amount, 0);
    return { world, simulation, dancer, enemies, events, run, use, tie, sum };
}

describe('Pas de Deux', () => {
    it('asks the ally who is aimed at, not another one nearby who joined earlier', async () => {
        const { world, use } = setUp('pasDeDeux');
        spawnActor(world, content, 'hexdealer', { x: 5, y: 2.2 });
        const asked = spawnActor(world, content, 'hexdealer', { x: 5, y: 0 });
        await use({ aim: { x: 5, y: 0 } });
        expect(world.ties).toMatchObject([{ kind: 'waltz', to: { actor: asked.id } }]);
    });

    it('asks nobody who is much further away than a suit can be thrown', async () => {
        const { world, use } = setUp('pasDeDeux');
        const friend = spawnActor(world, content, 'hexdealer', { x: 25, y: 0 });
        await use({ aim: { x: 25, y: 0 } });
        expect(world.ties).toHaveLength(1);
        expect(world.ties![0]!.to).not.toEqual({ actor: friend.id });
    });

    it('cuts whoever stays between both for what it says in a second', async () => {
        const { world, dancer, enemies, events, run, tie } = setUp('pasDeDeux', [[2, 0]]);
        const friend = spawnActor(world, content, 'hexdealer', { x: 4, y: 0 });
        tie('waltz', dancer, friend);
        await run(3);
        const cuts = events.filter(
            (event) => event.type === 'hit' && event.target === enemies[0]?.id && !event.cause,
        ).length;
        const { damage = 0, healing = 0 } = content.skills.pasDeDeux.values ?? {};
        const { damage: cut = 0, healing: healed = 0 } = content.skills.waltzCut.values ?? {};
        expect((cuts * cut) / 3).toBeCloseTo(damage, 1);
        expect((cuts * healed) / 3).toBeCloseTo(healing, 2);
    });
});

describe('Pirouette', () => {
    /** What someone at the middle takes, with ribbons laid that end at both of these spots, or one seam between them. */
    const cutBy = async (kind: 'seam' | 'held') => {
        const { dancer, enemies, run, use, tie, sum } = setUp('pirouette', [
            [6, 0.4],
            [6, -0.4],
            [4, 0],
        ]);
        const [one, two, middle] = enemies as [Actor, Actor, Actor];
        if (kind === 'seam') tie('seam', one, two);
        else tie('held', dancer, one);
        await run(0.1);
        await use();
        return sum(middle);
    };

    it('cuts someone in the way once with one ribbon, also with a stitch', async () => {
        const [held, seam] = [await cutBy('held'), await cutBy('seam')];
        expect(held).toBeGreaterThan(0);
        expect(seam / held).toBeCloseTo(1, 1);
    });
});

describe('a ribbon that comes home', () => {
    /** What someone takes whose edge is this far from the ribbon, or in it if negative. They are held in place. */
    const cut = async (skill: string, kind: 'unhugged' | 'runt', edge: number) => {
        const { enemies, dancer, run, tie, sum } = setUp(skill, [[5, 0]], kind);
        const [enemy] = enemies as [Actor];
        const spot = { x: 5, y: content.actors[kind].radius + edge };
        enemy.position = { ...spot };
        tie('laid', dancer, { x: 9, y: 0 });
        for (let tick = 0; tick < 40; tick++) {
            enemy.position = { ...spot };
            enemy.asleep = true;
            await run(1 / 60, tick === 6 ? { skill: 'secondary' } : {});
        }
        return sum(enemy);
    };

    it.each(['heartstrings', 'pirouette'])(
        'cuts a large boss as close to it as a small rat, with %s',
        async (skill) => {
            expect(await cut(skill, 'runt', 0.6)).toBeGreaterThan(0);
            expect(await cut(skill, 'unhugged', 0.05)).toBeGreaterThan(0);
        },
    );
});

describe('a ribbon that comes home by itself during the wind-up', () => {
    it('does not use up Costume Change for nothing', async () => {
        const { dancer, run, use, tie } = setUp('costumeChange');
        dancer.health = 20;
        tie('laid', dancer, { x: 0, y: 6 }, 0.15);
        await run(0.1);
        await use();
        const isOnCooldown = (dancer.cooldowns['costumeChange'] ?? 0) > 0;
        expect(isOnCooldown && dancer.health < 25).toBe(false);
    });
});

/** Holds a skill as `session.ts` does with this lag, and counts how often each side has it take effect. */
async function holdWithLag(skill: string, roundTrip: number, ribbonsOut: number) {
    const { world, simulation, dancer, run, tie } = setUp(skill);
    for (let i = 0; i < ribbonsOut; i++) tie('laid', dancer, { x: 0, y: 6 });
    await run(0.1);
    const ground = createGroundSource(content)(world);
    const snapshots: Actor[] = [];
    const inputs: ActorInput[] = [];
    let [served, foreseen, begun] = [0, 0, 0];
    let own = structuredClone(dancer);
    for (let tick = 0; tick < 240; tick++) {
        const input: ActorInput = { move: STILL, aim: { x: 6, y: 0 }, skill: 'secondary' };
        const known = tick - roundTrip;
        if (known >= 0) {
            own = structuredClone(snapshots[known]!);
            for (const sent of inputs.slice(known + 1))
                controlActor(own, sent, content, ground, () => {});
        }
        const before = own.action;
        controlActor(own, input, content, ground, () => foreseen++);
        if (own.action && !before) begun++;
        inputs.push(input);
        const events = await simulation.step(new Map([[dancer.id, input]]));
        served += events.filter(({ type }) => type === 'skill').length;
        snapshots.push(structuredClone(dancer));
    }
    return { served, foreseen, begun };
}

describe('holding a secondary skill with lag', () => {
    it.each(
        ['heartstrings', 'fanDance'].flatMap((skill) =>
            [100, 200, 300, 400, 600].map((ms) => [skill, ms] as const),
        ),
    )('%s is not begun without a ribbon, at a round trip of %i ms', async (skill, ms) => {
        const { served, begun } = await holdWithLag(skill, Math.round((ms / 1000) * 60), 2);
        expect(served).toBe(2);
        expect(begun).toBe(served);
    });

    it.each(
        ['heartstrings', 'fanDance'].flatMap((skill) =>
            [200, 300, 400, 600].map((ms) => [skill, ms] as const),
        ),
    )('%s takes effect as often as foreseen, at %i ms', async (skill, ms) => {
        const { served, foreseen } = await holdWithLag(skill, Math.round((ms / 1000) * 60), 2);
        expect(foreseen).toBe(served);
    });
});
