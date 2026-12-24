import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { DamageMix } from './stats.ts';
import { getHarm, getHealingShare } from './stats.ts';
import type { Actor, ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const theme = { hot: 0, main: 0, deep: 0 };
const base = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10_000 };
const hero: ActorDef = {
    ...{ ...base, team: 'players', skills: ['swing', 'blast', 'arrow', 'lance', 'frost'] },
};
const around = { range: 5, arc: Math.PI * 2 };
const quick = { windup: 0, recovery: 0.1, moveFactor: 0, area: around };

/** Flies ahead in steps of 1, and tells what it hits. */
const fly = (pierces: boolean): SkillDef => ({
    ...quick,
    async execute(ctx) {
        const met = new Set<number>();
        for (let x = 1; x <= 9; x++) {
            const at = { x, y: 0 };
            const from = { x: x - 1, y: 0 };
            const hits = { by: 'projectile', damage: 100, pierces } as const;
            for (const target of ctx.opponents(at, 0.3, { from, hits })) {
                if (met.has(target.id)) continue;
                met.add(target.id);
                void ctx.damage(target, 100, { direct: true });
                ctx.push(target, { x: 0, y: 5 }, 0.1);
                if (!pierces) return;
            }
            await ctx.wait(0.05);
        }
    },
});

/** What the engine told the status of Life, which is the content's. */
let told: { amount: number; share: number; buildUp: number }[] = [];

const createContent = (types: DamageMix, stats: ActorDef['stats'] = {}): Content => ({
    room: { width: 40, height: 40 },
    actors: {
        healer: { ...hero, types, stats },
        friend: hero,
        post: { ...base, team: 'monsters', skills: [] },
        sturdy: { ...hero, maxHealth: 10, neverDies: true },
        biter: { ...base, team: 'monsters', skills: ['swing'] },
    },
    skills: {
        swing: {
            ...quick,
            execute(ctx) {
                for (const target of ctx.targets({ by: 'body', damage: 100 }))
                    void ctx.damage(target, 100);
            },
        },
        blast: { ...quick, execute: (ctx) => void ctx.explode(ctx.user.position, 5, 100) },
        arrow: fly(false),
        lance: fly(true),
        frost: {
            ...quick,
            damageType: 'cold',
            execute: (ctx) => void ctx.explode(ctx.user.position, 5, 100),
        },
    },
    damageTypes: {
        ...{ physical: { name: 'Physical', theme }, kinetic: { name: 'Kinetic', theme } },
        ...{ fire: { name: 'Fire', theme }, cold: { name: 'Cold', theme } },
        ...{ static: { name: 'Static', theme }, nature: { name: 'Nature', theme } },
        ...{ force: { name: 'Force', theme }, spirit: { name: 'Spirit', theme } },
        life: {
            ...{ name: 'Life', theme, heals: 0.1 },
            onHit: ({ share, buildUp }, amount) => told.push({ amount, share, buildUp }),
        },
    },
});

function setup(types: DamageMix, stats?: ActorDef['stats']) {
    told = [];
    const content = createContent(types, stats);
    const world = createWorld(1);
    const events: SimEvent[] = [];
    const simulation = createSimulation(content, world, strictHost);
    const add = (kind: string, x: number, y = 0): Actor => {
        const actor = spawnActor(world, content, kind, { x, y });
        if (kind !== 'sturdy') actor.health = 5000;
        return actor;
    };
    const healer = add('healer', 0);
    const use = async (skill: string, aimed: Partial<ActorInput> = {}, user = healer) => {
        const slot = content.actors[user.kind]?.skills.indexOf(skill);
        const input = { move: { x: 0, y: 0 }, aim: { x: 9, y: 0 }, ...aimed };
        for (let tick = 0; tick < 60; tick++) {
            const now = tick === 0 ? ({ ...input, skill: slot } as ActorInput) : input;
            events.push(...(await simulation.step(new Map([[user.id, now]]))));
        }
    };
    const heals = () => events.filter((event) => event.type === 'heal');
    const hits = () => events.filter((event) => event.type === 'hit').map(({ target }) => target);
    return { add, healer, use, events, heals, hits };
}
const lost = (actor: Actor) => Math.round((5000 - actor.health) * 1000) / 1000;

describe('a mix', () => {
    it.each([
        [{ fire: 1 }, 0, 1],
        [{ fire: 0.995, life: 0.005 }, 0, 0.995],
        [{ fire: 0.99, life: 0.01 }, 0.01, 0.99],
        [{ fire: 0.5, life: 0.5 }, 0.5, 0.5],
        [{ life: 1 }, 1, 0],
    ])('of %j heals with %d and harms with %d', (mix, healing, harm) => {
        expect(getHealingShare(mix)).toBe(healing);
        expect(getHarm(mix).share).toBeCloseTo(harm);
        if (harm > 0) expect(getHarm(mix).types).toEqual({ fire: 1 });
    });
});

describe('what heals', () => {
    it.each([
        [0, 100, 0],
        [0.01, 99, 0.1],
        [0.5, 50, 5],
        [1, 0, 10],
    ])(
        'takes its share of %d from enemies and gives allies a part',
        async (life, dealt, healed) => {
            const { add, use, hits, healer } = setup({ physical: 1 - life, life });
            const [post, friend] = [add('post', 2), add('friend', -2)];
            await use('swing');
            expect(lost(post)).toBeCloseTo(dealt);
            expect(-lost(friend)).toBeCloseTo(healed);
            // Also a hit that does nothing is one, but only on the enemy.
            expect(hits()).toEqual([post.id]);
            expect(lost(healer)).toBe(0);
        },
    );

    it('counts everything that increases it once each, and never hits', async () => {
        const stats = { healingPower: 50, criticalChance: 1, criticalDamage: 0.5 };
        const { add, use, heals, hits } = setup({ life: 1 }, { ...stats, lifeIncreased: 1 });
        const friend = add('friend', 2);
        await use('swing');
        // A tenth of 100, doubled, half as much again for the critical hit and for Healing Power.
        expect(-lost(friend)).toBeCloseTo(45);
        expect(heals()).toMatchObject([{ target: friend.id, critical: true, damageType: 'life' }]);
        expect(hits()).toEqual([]);
    });

    it('heals its user only by explosions', async () => {
        const { healer, use } = setup({ life: 1 });
        await use('swing');
        await use('lance', { ally: healer.id });
        expect(lost(healer)).toBe(0);
        await use('blast');
        expect(-lost(healer)).toBeCloseTo(10);
    });

    it('leaves out skills with a type of their own', async () => {
        const { add, healer, use } = setup({ life: 1 });
        const [post, friend] = [add('post', 2), add('friend', -2)];
        await use('frost');
        expect([post, friend, healer].map(lost)).toEqual([100, 0, 0]);
    });

    it('leaves its status by what it heals, also at full health', async () => {
        const { add, use, heals } = setup({ life: 1 }, { healingPower: 100, lifeBuildUp: 0.5 });
        const friend = add('friend', 2);
        friend.health = 10_000;
        await use('swing');
        expect(heals()).toMatchObject([{ amount: 0 }]);
        expect(told).toEqual([{ amount: 20, share: 1, buildUp: 1.5 }]);
    });
});

describe('an aim', () => {
    /** An enemy before the ally, one behind them, and what each lost. */
    const shoot = async (skill: string, isAimed: boolean, life = 0.5) => {
        const { add, use, events } = setup({ physical: 1 - life, life });
        const [near, friend, far] = [add('post', 2), add('friend', 4), add('post', 6)];
        await use(skill, isAimed ? { ally: friend.id } : {});
        const cast = events.find(({ type }) => type === 'skill');
        expect('healsWith' in (cast ?? {})).toBe(isAimed && life >= 0.01);
        expect(friend.drag).toBeUndefined();
        expect(friend.position).toEqual({ x: 4, y: 0 });
        return [near, friend, far].map(lost);
    };

    it('at an ally ignores enemies up to them, and only what pierces goes on', async () => {
        expect(await shoot('arrow', true)).toEqual([0, -5, 0]);
        expect(await shoot('lance', true)).toEqual([0, -5, 50]);
    });

    it('at anything else flies through allies', async () => {
        expect(await shoot('arrow', false)).toEqual([50, 0, 0]);
        expect(await shoot('lance', false)).toEqual([50, 0, 50]);
    });

    it('at an ally means nothing without what heals', async () => {
        expect(await shoot('arrow', true, 0)).toEqual([100, 0, 0]);
        expect(await shoot('lance', true, 0)).toEqual([100, 0, 100]);
        expect(await shoot('arrow', true, 0.005)).toEqual([99.5, 0, 0]);
    });
});

it('leaves those who never die the last of their health', async () => {
    const { add, use } = setup({ physical: 1 });
    const [biter, sturdy] = [add('biter', 2), add('sturdy', 3)];
    await use('swing', {}, biter);
    expect(sturdy.health).toBe(1);
});
