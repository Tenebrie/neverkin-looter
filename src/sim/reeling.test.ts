import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { TICK_RATE } from './config.ts';
import type { Content, SkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, moveSpeed: 4, acceleration: 1000, maxHealth: 100, neverDies: true };
const createHit = (damage: number): SkillDef => ({
    ...{ windup: 0, recovery: 0, moveFactor: 1, area: { range: 30, arc: 6.3 }, attack: 'light' },
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, damage);
    },
});
const smash: SkillDef = {
    ...{ windup: 1, recovery: 0.2, moveFactor: 0, area: { range: 3, arc: 3 }, isWarned: true },
    execute() {},
};
const SPEED = 10;
const run: SkillDef = {
    ...{ windup: 0.1, recovery: 1, moveFactor: 0, area: { range: 9, arc: 3 }, cooldown: 60 },
    carries: { by: 'dash', speed: () => SPEED, steering: 'none' },
    async execute(ctx) {
        while (ctx.isInUse()) await ctx.wait(0.05);
        // Not if it was broken off.
        ctx.show(ctx.user.position, 1);
    },
};
const skills = { scratch: 4, small: 10, big: 25, hard: 40 };
type Hit = keyof typeof skills;
const HITS = Object.keys(skills) as Hit[];
const content = {
    room: { width: 80, height: 80 },
    actors: {
        ogre: { ...body, team: 'monsters', skills: ['smash', 'run'] },
        ox: { ...body, team: 'monsters', skills: ['smash', 'run'], heavy: true },
        king: { ...body, team: 'monsters', skills: ['smash', 'run'], title: 'The King' },
        hero: { ...body, team: 'players', skills: HITS },
    },
    skills: {
        ...{ smash, run },
        ...Object.fromEntries(HITS.map((name) => [name, createHit(skills[name])])),
    },
} as unknown as Content;
/** Of its own, so that balance changes don't matter here. */
const RULES = { light: 0.1, heavy: 0.1, from: 0.03, onHeavy: 0.5, reels: 0.8, breaks: 0.3 };

/** An enemy does something, while heroes hit it at some ticks. It is as healthy as before after each tick. */
async function meet(
    hits: (tick: number) => Hit | undefined,
    {
        kind = 'ogre',
        does = {},
        ticks = 120,
        heroes = 1,
    }: { kind?: string; does?: Partial<ActorInput>; ticks?: number; heroes?: number } = {},
) {
    const world = createWorld();
    world.handling = { setBack: RULES, knock: { light: 0, heavy: 0 } };
    const simulation = createSimulation(content, world, strictHost);
    const group = Array.from({ length: heroes }, (_, index) =>
        spawnActor(world, content, 'hero', { x: -2, y: index * 2 }),
    );
    const foe = spawnActor(world, content, kind, { x: 0, y: 0 });
    const states: Pick<Actor, 'position' | 'action'>[] = [];
    const events: SimEvent[] = [];
    for (let tick = 0; tick < ticks; tick++) {
        foe.health = 100;
        const hit = hits(tick);
        const input: ActorInput = {
            ...{ move: { x: 0, y: 0 }, aim: { x: 40, y: 0 } },
            ...(hit && { skill: HITS.indexOf(hit) }),
        };
        events.push(
            ...(await simulation.step(
                new Map<number, ActorInput>([
                    ...group.map(({ id }) => [id, input] as const),
                    [foe.id, { move: { x: 0, y: 0 }, aim: { x: 40, y: 0 }, ...does }],
                ]),
            )),
        );
        states.push(structuredClone({ position: foe.position, action: foe.action }));
    }
    const count = (type: SimEvent['type']) =>
        events.filter((one) => one.type === type && 'actor' in one && one.actor === foe.id).length;
    const told = events.flatMap((one) => (one.type === 'hit' ? [one.reels] : []));
    return { states, events, told, count };
}
const at = (when: number, hit: Hit) => (tick: number) => (tick === when ? hit : undefined);
const WALKS = { does: { move: { x: 0, y: 1 } } };
const SMASHES = { does: { skill: 0 as const } };
const RUNS = { does: { skill: 1 as const } };

describe('someone who is hit hard', () => {
    /** For how long they stand still, in seconds. */
    const getStill = async (hit: Hit, kind = 'ogre') => {
        const { states, told } = await meet(at(20, hit), { ...WALKS, kind });
        const still = states.filter(
            ({ position }, tick) => tick > 0 && position.y === states[tick - 1]?.position.y,
        ).length;
        return { still: still / TICK_RATE, told: told[0] ?? 0 };
    };

    it('stands still for longer the more it took, and not at all for a scratch', async () => {
        expect((await getStill('scratch')).still).toBe(0);
        const small = await getStill('small');
        const hard = await getStill('hard');
        expect(small.still).toBeGreaterThan(0.1);
        expect(small.still).toBeLessThan(0.25);
        expect(hard.still).toBeGreaterThan(0.55);
        expect(hard.still).toBeLessThan(0.8);
        // Whoever shows it hears just as much.
        for (const { still, told } of [small, hard])
            expect(Math.abs(still - told)).toBeLessThan(0.04);
    });

    it('begins no attack meanwhile', async () => {
        const { states } = await meet(at(0, 'hard'), SMASHES);
        const begins = states.findIndex(({ action }) => action !== null);
        expect(begins / TICK_RATE).toBeGreaterThan(0.55);
        expect(begins / TICK_RATE).toBeLessThan(0.8);
    });

    it('feels less of it if heavy, and nothing as a boss', async () => {
        const ox = await getStill('hard', 'ox');
        expect(ox.still).toBeGreaterThan(0.1);
        expect(ox.still).toBeLessThan((await getStill('hard')).still * 0.6);
        expect((await getStill('hard', 'king')).still).toBe(0);
    });

    it('reels for longer from a harder hit, but not from more of the same', async () => {
        const once = await meet(at(0, 'small'), WALKS);
        const twice = await meet(
            (tick) => (tick % 4 === 0 && tick < 20 ? 'small' : undefined),
            WALKS,
        );
        expect(twice.states.at(-1)?.position.y).toBeCloseTo(once.states.at(-1)?.position.y ?? 0);
        const harder = await meet(
            (tick) => (tick === 0 ? 'small' : tick === 4 ? 'hard' : undefined),
            WALKS,
        );
        expect(harder.told[1]).toBeGreaterThan(0.4);
    });
});

describe('an attack that is wound up', () => {
    it('is broken off by a hard hit, at any time before it lands', async () => {
        for (const when of [5, 30, 50, 58]) {
            const { states, count } = await meet(at(when, 'hard'), { ...SMASHES, ticks: 70 });
            expect(states[when - 1]?.action?.skill).toBe('smash');
            expect(states[when + 1]?.action).toBeNull();
            expect(count('skill')).toBe(0);
        }
    });

    it('goes on after a smaller one, and after one that is hard only for others', async () => {
        for (const [hit, kind] of [
            ['big', 'ogre'],
            ['hard', 'ox'],
            ['hard', 'king'],
        ] as const) {
            const { states } = await meet(at(50, hit), { ...SMASHES, kind });
            expect(states[51]?.action?.skill).toBe('smash');
        }
    });

    it.each([
        ['one', 1],
        ['four', 4],
    ])('still lands now and then if %s of them hit all the time', async (_, heroes) => {
        for (const hit of ['small', 'big', 'hard'] as const) {
            const { count } = await meet(() => hit, { ...SMASHES, heroes, ticks: 600 });
            expect(count('skill')).toBeGreaterThanOrEqual(2);
        }
    });
});

describe('a dash that is under way', () => {
    const getEnd = async (hit?: Hit, kind = 'ogre') => {
        const { states, events } = await meet((tick) => (tick === 20 ? hit : undefined), {
            ...RUNS,
            kind,
        });
        const isCancelled = events.some(({ type }) => type === 'cancel');
        return { x: states.at(-1)?.position.x ?? 0, state: states[22], isCancelled };
    };

    it('ends with a hard hit, and its skill with it', async () => {
        const free = await getEnd();
        expect(free.x).toBeGreaterThan(8);
        const { x, state, isCancelled } = await getEnd('hard');
        expect(x).toBeLessThan(free.x * 0.4);
        expect(state?.action).toBeNull();
        expect(isCancelled).toBe(true);
    });

    it('gets slower with a smaller one, for the rest of its way', async () => {
        const free = await getEnd();
        const [small, big] = [await getEnd('small'), await getEnd('big')];
        expect(small.x).toBeLessThan(free.x - 0.5);
        expect(big.x).toBeLessThan(small.x - 0.5);
        expect(big.x).toBeGreaterThan(free.x * 0.5);
        expect(big.isCancelled).toBe(false);
        expect((await getEnd('scratch')).x).toBeCloseTo(free.x);
    });

    it('of a boss goes on as ever', async () => {
        expect((await getEnd('hard', 'king')).x).toBeCloseTo((await getEnd()).x);
    });
});
