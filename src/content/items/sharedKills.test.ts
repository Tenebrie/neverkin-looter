import { describe, expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { giveBuff } from '../../sim/buffs.ts';
import type { Content } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import { fitsSlot, getItemDef } from '../../sim/items.ts';
import { createSimulation } from '../../sim/simulation.ts';
import type { Actor } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content as game } from '../gameContent.ts';

// Uniques that go by killing blows, so that a friend may finish what their wearers have hurt.

const still = { x: 0, y: 0 };
/** One small hit on everyone close by to the east. */
const poke: Content['skills'][string] = {
    ...{ windup: 0, recovery: 0.1, moveFactor: 0 },
    area: { range: 2, arc: 1 },
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, 1);
    },
};
const content: Content = {
    ...game,
    actors: {
        ...game.actors,
        poker: { ...game.actors.player, body: game.bodies.human, skills: ['poke'] },
        visitor: {
            ...{ team: 'monsters', radius: 0.5, moveSpeed: 0, acceleration: 1, skills: [] },
            maxHealth: 1000,
        },
    },
    skills: { ...game.skills, poke },
};

type Has = { stacks?: Record<string, number>; harm?: Record<string, number> };

/**
 * One visitor in reach of everyone's pokes and others in a row behind it, out of their reach. First, so many wearers poke,
 * then what they leave is cleared, and a friend who wears nothing finishes the one in front, who `has` this. Those behind
 * have as much and as little health if they are `frail`, and all wearers have hurt them.
 */
async function finishTogether(
    kind: string,
    has: Has,
    { wearers = 1, others = 1, frail = false, pokesFirst = true } = {},
) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const add = (index: number) => spawnActor(world, content, 'poker', { x: 0, y: 0.01 * index });
    const team = Array.from({ length: wearers }, (_, index) => add(index));
    const friend = add(wearers);
    const slot = content.actors.poker?.body?.slots.find((one) =>
        fitsSlot(getItemDef(content, kind), one),
    );
    for (const wearer of team)
        wearer.inventory = { bag: [], worn: { [slot?.name ?? '']: { id: world.nextId++, kind } } };
    const visitors = Array.from({ length: others + 1 }, (_, index) =>
        spawnActor(world, content, 'visitor', { x: 2 + 2 * index, y: 0 }),
    );
    const [front, ...behind] = visitors as [Actor, ...Actor[]];

    const events: SimEvent[] = [];
    const everyone = [...team, friend];
    const step = async (attackers: readonly Actor[]) => {
        const input = { move: still, aim: { x: 99, y: 0 } };
        const inputs = everyone.map(
            (one) =>
                [
                    one.id,
                    attackers.includes(one) ? { ...input, skill: 0 as const } : input,
                ] as const,
        );
        events.push(...(await simulation.step(new Map(inputs))));
    };
    const attack = async (attackers: readonly Actor[]) => {
        await step(attackers);
        for (let tick = 0; tick < 12; tick++) await step([]);
    };

    if (pokesFirst)
        for (const reached of frail ? visitors : [front]) {
            const { position } = reached;
            reached.position = { x: 2, y: 0 };
            await attack(team);
            reached.position = position;
        }
    for (const visitor of visitors) {
        visitor.buffs = {};
        if (visitor !== front && !frail) continue;
        visitor.health = 0.5;
        for (const [buff, stacks] of Object.entries(has.stacks ?? {}))
            giveBuff(content, visitor, buff, friend.id, { stacks });
        for (const [buff, harm] of Object.entries(has.harm ?? {}))
            giveBuff(content, visitor, buff, friend.id, { harm });
    }
    events.length = 0;
    await attack([friend]);

    // Only around the dead, as what flies out of them may show where it lands as well.
    const isDead = ({ x }: { x: number }) =>
        visitors.some(({ health, position }) => health <= 0 && position.x === x);
    const explosions = events.flatMap((event) =>
        event.type === 'explosion' && event.item === kind && isDead(event.position)
            ? [event.source]
            : [],
    );
    const countFor = ({ id }: Actor) => explosions.filter((source) => source === id).length;
    return {
        ...{ front, behind },
        /** How often it went off, for each wearer. */
        times: team.map(countFor),
        deaths: events.filter(({ type }) => type === 'death').length,
    };
}

const stacksOf = (actor: Actor | undefined, buff: string) => actor?.buffs[buff]?.stacks ?? 0;
const sum = (amounts: readonly number[]) => amounts.reduce((all, one) => all + one, 0);

const CASES: [kind: string, has: Has][] = [
    ['kindlingPouch', { harm: { burning: 60 } }],
    ['sporeCrown', { stacks: { poisoned: 2000 } }],
    ['shelfDefense', { stacks: { nailed: 3 } }],
];

describe.each(CASES)('%s', (kind, has) => {
    it('goes off when a friend finishes whom its wearer has hurt', async () => {
        const { front, times } = await finishTogether(kind, has);
        expect(front.health).toBe(0);
        expect(times).toEqual([1]);
    });

    it('does nothing for a wearer who had no part in it', async () => {
        const { front, times } = await finishTogether(kind, has, { pokesFirst: false });
        expect(front.health).toBe(0);
        expect(times).toEqual([0]);
    });

    it('goes off once for each of two wearers', async () => {
        const { times } = await finishTogether(kind, has, { wearers: 2 });
        expect(times).toEqual([1, 1]);
    });

    it('goes off at most once for each wearer and death in a whole pack', async () => {
        const { times, deaths } = await finishTogether(kind, has, {
            ...{ wearers: 3, others: 5, frail: true },
        });
        expect(deaths).toBeLessThanOrEqual(6);
        for (const count of times) {
            expect(count).toBeGreaterThanOrEqual(1);
            expect(count).toBeLessThanOrEqual(deaths);
        }
    });
});

it('lets the Kindling Pouch of each wearer hurt whoever is near', async () => {
    const lost = async (wearers: number) => {
        const { behind } = await finishTogether(...CASES[0]!, { wearers });
        return 1000 - behind[0]!.health;
    };
    const [one, two] = [await lost(1), await lost(2)];
    expect(one).toBeGreaterThan(20);
    expect(two).toBeCloseTo(2 * one, 0);
});

it('lets the Spore Crown of each wearer pass on half of the poison', async () => {
    const caught = async (wearers: number) => {
        const { behind } = await finishTogether(...CASES[1]!, { wearers });
        return stacksOf(behind[0], 'poisoned');
    };
    const one = await caught(1);
    // Some of it wears off meanwhile.
    expect(one).toBeGreaterThan(900);
    expect(one).toBeLessThanOrEqual(1000);
    expect(await caught(2)).toBeGreaterThan(1.8 * one);
});

it('lets the Shelf Defense of each wearer send out every nail', async () => {
    const landed = async (wearers: number) => {
        const { behind } = await finishTogether(...CASES[2]!, { wearers });
        return sum(behind.map((visitor) => stacksOf(visitor, 'nailed')));
    };
    expect(await landed(1)).toBe(3);
    // The fifth of six holds them, and starts over.
    expect(await landed(2)).toBe(1);
});
