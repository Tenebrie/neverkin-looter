import { describe, expect, it } from 'vitest';
import { createPlainTypes } from '../../tests/support/plainTypes.ts';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { EventOf, SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const theme = { hot: 0, main: 0, deep: 0 };
const base = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 1000 };
const quick = {
    attack: 'light',
    ...{ windup: 0, recovery: 0.6, moveFactor: 0 },
    area: { range: 40, arc: Math.PI * 2 },
} as const;
const HITS_FOR = [10, 30, 20];
const skills = ['jab', 'sweep', 'volley', 'comeback', 'twice'];

/** Whoever stands on the line y = 0, from left to right. */
const listFront = (targets: readonly Actor[]) =>
    targets
        .filter(({ position }) => Math.abs(position.y) < 0.1)
        .sort((a, b) => a.position.x - b.position.x);

const hero: ActorDef = { ...base, team: 'players', skills };
const rat: ActorDef = { ...base, team: 'monsters', skills: [] };
const define = (execute: SkillDef['execute']): SkillDef => ({ ...quick, execute });

const content: Content = {
    room: { width: 100, height: 100, props: [{ kind: 'wall', position: { x: 0, y: -8 } }] },
    props: { wall: { solid: { width: 90, depth: 1 }, isTall: true } },
    actors: {
        hero,
        lucky: { ...hero, stats: { criticalChance: 1, criticalDamage: 1 } },
        eager: { ...hero, react: { hit: (ctx) => ctx.give(ctx.self, 'glad') } },
        burner: { ...hero, types: { fire: 1 } },
        rat,
        frail: { ...rat, maxHealth: 20 },
        proof: { ...rat, stats: { fireResistance: 100 } },
    },
    damageTypes: createPlainTypes({
        fire: { name: 'Fire', theme, onHit: (ctx) => ctx.give('singed') },
    }),
    buffs: {
        linked: { seconds: 60, sharesHits: { within: 15 } },
        singed: { seconds: 60, maxStacks: 1000 },
        glad: { seconds: 60, maxStacks: 1000 },
    },
    skills: {
        /** Hits only the first. */
        jab: define((ctx) => {
            const [first] = listFront(ctx.targets());
            if (first) void ctx.damage(first, 10);
        }),
        /** Hits everyone in front, each for something else. */
        sweep: define((ctx) => {
            for (const [i, target] of listFront(ctx.targets()).entries())
                void ctx.damage(target, HITS_FOR[i % HITS_FOR.length]!);
        }),
        /** One shot after another on the first. */
        volley: define(async (ctx) => {
            for (const amount of HITS_FOR) {
                const [first] = listFront(ctx.targets());
                if (first) void ctx.damage(first, amount);
                await ctx.wait(0.1);
            }
        }),
        /** Hits the first, and a moment later twice someone whom that was shared with. */
        comeback: define(async (ctx) => {
            const [first] = listFront(ctx.targets());
            if (first) void ctx.damage(first, 10);
            await ctx.wait(0.1);
            const other = ctx.targets().find(({ position }) => position.y > 0.1);
            if (other) for (const amount of [25, 25]) void ctx.damage(other, amount);
        }),
        /** Two attacks in one long use. */
        twice: define(async (ctx) => {
            for (let i = 0; i < 2; i++) {
                const [first] = listFront(ctx.targets());
                if (first) void ctx.damage(first, 10);
                await ctx.waitForNextAttack(0.2);
            }
        }),
    },
};

interface Enemy {
    at: readonly [x: number, y: number];
    kind?: string;
    isLinked?: boolean;
}

function setUp(enemies: readonly Enemy[], kinds: readonly string[] = ['hero']) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const heroes = kinds.map((kind) => spawnActor(world, content, kind, { x: -2, y: 0 }));
    const buffs = { linked: 1 };
    const rats = enemies.map(({ at: [x, y], kind = 'rat', isLinked = true }) =>
        spawnActor(world, content, kind, { x, y }, isLinked ? { buffs } : {}),
    );
    const events: SimEvent[] = [];
    const use = async (skill: string, by = heroes, more: Partial<ActorInput> = {}) => {
        const still = { move: { x: 0, y: 0 }, aim: { x: 10, y: 0 } satisfies Vec2 };
        for (let tick = 0; tick < 40; tick++) {
            const input = {
                ...still,
                ...more,
                ...(tick === 0 && { skill: skills.indexOf(skill) }),
            };
            events.push(
                ...(await simulation.step(
                    new Map(heroes.map((one) => [one.id, by.includes(one) ? input : still])),
                )),
            );
        }
    };
    const hits = () => events.filter((event): event is EventOf<'hit'> => event.type === 'hit');
    /** What each of them lost. */
    const lost = () =>
        rats.map(({ id }) =>
            hits().reduce((sum, { target, amount }) => (target === id ? sum + amount : sum), 0),
        );
    return { world, heroes, rats, events, use, hits, lost };
}

describe('a hit on one of those who share them', () => {
    it('takes its full damage from all others who do, and nothing from anyone else', async () => {
        const { use, lost, hits, rats } = setUp([
            { at: [0, 0] },
            { at: [2, 3] },
            { at: [4, 3] },
            { at: [6, 3], isLinked: false },
        ]);
        await use('jab');
        expect(lost()).toEqual([10, 10, 10, 0]);
        const shared = hits().filter(({ cause }) => cause === 'shared');
        expect(shared.map(({ from }) => from)).toEqual([rats[0]!.id, rats[0]!.id]);
    });

    it('is shared by nobody if whoever it is on has no part in it', async () => {
        const { use, lost } = setUp([{ at: [0, 0], isLinked: false }, { at: [2, 3] }]);
        await use('jab');
        expect(lost()).toEqual([10, 0]);
    });

    it('goes through the resistances of each', async () => {
        const enemies = [{ at: [0, 0] }, { at: [2, 3], kind: 'proof' }, { at: [4, 3] }] as const;
        const { use, lost } = setUp(enemies, ['burner']);
        await use('jab');
        const [first, second = 10, third] = lost();
        expect([first, third]).toEqual([10, 10]);
        expect(second).toBeLessThan(10);

        // Nor does it matter what the one who was hit took off it.
        const turned = setUp([{ at: [0, 0], kind: 'proof' }, { at: [2, 3] }], ['burner']);
        await turned.use('jab');
        expect(turned.lost()[0]).toBeLessThan(10);
        expect(turned.lost()[1]).toBe(10);
    });

    it('is as hard as a critical one was, and not critical again', async () => {
        const { use, lost, hits } = setUp([{ at: [0, 0] }, { at: [2, 3] }], ['lucky']);
        await use('jab');
        const [first = 0, second] = lost();
        expect(first).toBeGreaterThan(10);
        expect(second).toBeCloseTo(first);
        expect(hits().map(({ critical = false }) => critical)).toEqual([true, false]);
    });

    it('only gets as far as it says, and not through a wall', async () => {
        const { use, lost } = setUp([
            { at: [0, 0] },
            { at: [14, 3] },
            { at: [16, 3] },
            { at: [0, -10] },
        ]);
        await use('jab');
        expect(lost()).toEqual([10, 10, 0, 0]);
    });

    it('is also that of a friend', async () => {
        const { use, lost, heroes } = setUp([{ at: [0, 0] }, { at: [2, 3] }], ['hero', 'hero']);
        await use('jab', [heroes[1]!]);
        expect(lost()).toEqual([10, 10]);
        await use('jab');
        expect(lost()).toEqual([30, 30]);
    });

    it('is the same for someone who sees it all late', async () => {
        const { use, lost, world } = setUp([{ at: [0, 0] }, { at: [2, 3] }]);
        await use('jab');
        await use('jab', undefined, { saw: world.tick - 12 });
        expect(lost()).toEqual([20, 20]);
    });
});

describe('one attack', () => {
    it('hurts everyone at most once: whoever it hits by that, and the others by its hardest hit', async () => {
        const { use, lost } = setUp([
            ...([0, 2, 4] as const).map((x) => ({ at: [x, 0] as const })),
            { at: [2, 3] },
            { at: [4, 3] },
        ]);
        await use('sweep');
        expect(lost()).toEqual([10, 30, 20, 30, 30]);
    });

    it('never multiplies twenty by twenty', async () => {
        const { use, hits } = setUp(Array.from({ length: 20 }, (_, i) => ({ at: [i * 0.7, 0] })));
        await use('sweep');
        expect(hits()).toHaveLength(20);
        expect(hits().some(({ cause }) => cause)).toBe(false);
    });

    it('takes only its hardest shot from the others, however many it has', async () => {
        const { use, lost } = setUp([{ at: [0, 0] }, { at: [2, 3] }]);
        await use('volley');
        expect(lost()).toEqual([60, 30]);
    });

    it('takes no more from someone whom it hits after they had a part in it', async () => {
        const { use, lost } = setUp([{ at: [0, 0] }, { at: [2, 3] }]);
        await use('comeback');
        // 50 of its own, of which 10 were taken before. The first, whom it had hit itself, has no part in those.
        expect(lost()).toEqual([10, 50]);
    });

    it('is another one for each attack of a long use', async () => {
        const { use, lost } = setUp([{ at: [0, 0] }, { at: [2, 3] }]);
        await use('twice');
        expect(lost()).toEqual([20, 20]);
    });
});

describe('what is shared', () => {
    it('sets off nothing', async () => {
        const [first, second] = [{ at: [0, 0] }, { at: [2, 3] }] as const;
        const burnt = setUp([first, second], ['burner']);
        await burnt.use('jab');
        expect(burnt.rats.map(({ buffs }) => buffs['singed']?.stacks ?? 0)).toEqual([1, 0]);
        expect(burnt.hits().map(({ knock }) => knock !== undefined)).toEqual([true, false]);
        expect(burnt.rats[1]!.position).toEqual({ x: 2, y: 3 });

        const glad = setUp([first, second], ['eager']);
        await glad.use('jab');
        expect(glad.heroes[0]!.buffs['glad']?.stacks).toBe(1);
    });

    it('can kill, which counts for whoever hit', async () => {
        const { use, events, world, heroes, rats } = setUp([
            { at: [0, 0] },
            { at: [2, 3], kind: 'frail' },
            { at: [4, 3] },
        ]);
        await use('jab');
        await use('jab');
        const deaths = events.filter(({ type }) => type === 'death');
        expect(deaths).toMatchObject([{ actor: rats[1]!.id }]);
        expect(world.actors).not.toContain(rats[1]);
        const last = events.findLast(
            (event) => event.type === 'hit' && event.target === rats[1]!.id,
        );
        expect(last).toMatchObject({ source: heroes[0]!.id });
    });

    it('also comes of a hit that kills', async () => {
        const { use, lost } = setUp([{ at: [0, 0], kind: 'frail' }, { at: [2, 3] }]);
        await use('jab');
        await use('jab');
        expect(lost()).toEqual([20, 20]);
    });
});
