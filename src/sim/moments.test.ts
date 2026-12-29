import { beforeEach, describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { defineAffix } from './affixes.ts';
import { giveBuff } from './buffs.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content } from './content.ts';
import type { BodyDef, Item, ItemDef } from './items.ts';
import type { MomentContext, Reactions } from './moments.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const MOMENTS = Object.keys({
    update: true,
    pulse: true,
    hit: true,
    anyHit: true,
    swing: true,
    kill: true,
    killOrAssist: true,
    allyKillOrAssist: true,
    hitTaken: true,
    damaged: true,
    allyDamaged: true,
    absorbed: true,
    shielded: true,
} satisfies Record<keyof Reactions, true>) as (keyof Reactions)[];

/** What was heard: by whom, and what. */
let heard: (readonly [who: string, moment: string])[] = [];

/** Reacts to everything by writing it down. */
const listen = (who: string): Reactions<MomentContext> =>
    Object.fromEntries(MOMENTS.map((name) => [name, () => void heard.push([who, name])]));

const slot = { at: { x: 0, y: 0 }, size: { width: 1, height: 1 }, takes: 'trinket' };
const body: BodyDef = {
    slots: ['a', 'b', 'c'].map((name) => ({ ...slot, name, label: name })),
    size: { width: 3, height: 1 },
};
const trinket = { wornOn: 'trinket', shape: ['#'], icon: '', name: '', outfit: 'Set' } as const;
const suffix = { kind: 'suffix', rollsOn: {}, tiers: [{ level: 1, min: 1, max: 1 }] } as const;
const fighter = { radius: 0.5, acceleration: 1000, moveSpeed: 0, maxHealth: 100, skills: ['jab'] };
const hero: ActorDef = { ...fighter, team: 'players', body };
const monster: ActorDef = { ...fighter, team: 'monsters' };
/** Uses its skill all the time. */
const think = () => ({ move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, skill: 0 });

const items: Record<string, ItemDef> = {
    loud: { ...trinket, react: listen('item'), implicit: { id: 'implicit', value: 1 } },
    plain: trinket,
    // Works only for those with bare hands, which it leaves to others.
    needy: { ...trinket, react: listen('needy'), needs: () => false },
};

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            ...hero,
            react: listen('actor'),
            maxHealth: 1000,
            stats: { fireResistance: 50, barrier: 1 },
        },
        friend: { ...hero, react: {} },
        dummy: monster,
        weakling: { ...monster, maxHealth: 5 },
        burner: { ...monster, skills: ['burn'], think },
        spiky: {
            ...monster,
            react: { hitTaken: (ctx, { by }) => by && ctx.damage(by, 1, { physical: 1 }) },
        },
        spikyHero: {
            ...hero,
            react: {
                hitTaken(ctx, { by }) {
                    heard.push(['spikyHero', 'hitTaken']);
                    if (by) ctx.damage(by, 1, { physical: 1 });
                },
            },
        },
        vengeful: {
            ...hero,
            react: {
                anyHit(ctx, { target }) {
                    heard.push(['vengeful', 'anyHit']);
                    ctx.damage(target, 1, { physical: 1 });
                },
            },
        },
    },
    skills: {
        jab: {
            ...{ windup: 0, recovery: 1 / TICK_RATE, moveFactor: 1 },
            area: { range: 3, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
        burn: {
            ...{ windup: 0, recovery: 1 / TICK_RATE, moveFactor: 1, damageType: 'fire' },
            area: { range: 3, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
    },
    buffs: {
        first: { react: listen('first buff') },
        second: { react: listen('second buff') },
        thief: { react: { update: (ctx) => ctx.take(ctx.self, 'first') } },
        ill: { wear: 4 },
        echo: { react: { hit: (ctx, { target }) => ctx.damage(target, 1, { physical: 1 }) } },
        // What it does counts as whoever gave it.
        curse: { react: { hitTaken: (ctx) => ctx.wear(ctx.self, 1000) } },
    },
    items,
    affixes: {
        affix: defineAffix({ ...suffix, name: '', family: 'affix', react: listen('affix') }),
    },
    implicits: { implicit: { name: '', pieces: 1, react: listen('implicit') } },
};

beforeEach(() => {
    heard = [];
});

function setup(kind: string, foe?: string) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const add = (one: string, x: number) => spawnActor(world, content, one, { x, y: 0 });
    const self = add(kind, 0);
    const enemy = foe === undefined ? undefined : add(foe, 1);
    const still = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } };
    const step = async (input: Partial<ActorInput> = {}, ticks = 1) => {
        for (let i = 0; i < ticks; i++)
            await simulation.step(new Map([[self.id, { ...still, ...input }]]));
    };
    return { world, self, enemy, add, step };
}

function equip(actor: Actor, kinds: readonly string[] = ['loud', 'plain', 'plain']) {
    const worn = kinds.map((kind, index): [string, Item] => [
        'abc'.charAt(index),
        // Only the first has the affix, so that everyone listens once.
        { id: 900 + index, kind, ...(index === 0 && { affixes: [{ id: 'affix', value: 1 }] }) },
    ]);
    actor.inventory = { bag: [], worn: Object.fromEntries(worn) };
    for (const buff of ['first', 'second']) giveBuff(content, actor, buff, actor.id);
}

const IN_ORDER = ['actor', 'first buff', 'second buff', 'item', 'implicit', 'affix'];
const whoHeard = (moment: string) =>
    heard.filter(([, name]) => name === moment).map(([who]) => who);

/** A fight in which everything happens. */
async function fight(prepare: (self: Actor) => void) {
    const { self, add, step } = setup('hero', 'weakling');
    prepare(self);
    const friend = add('friend', 5);
    giveBuff(content, friend, 'ill', friend.id);
    await step({ skill: 0 });
    add('burner', 1);
    await step({}, TICK_RATE);
}

describe('every kind of content', () => {
    it.each(MOMENTS)('hears %s, always in the same order', async (moment) => {
        await fight(equip);
        const who = whoHeard(moment);
        expect(who.length).toBeGreaterThan(0);
        expect(who.length % IN_ORDER.length).toBe(0);
        who.forEach((one, index) => expect(one).toBe(IN_ORDER[index % IN_ORDER.length]));
    });

    it('stops as soon as it is taken off', async () => {
        const { self, step } = setup('hero');
        equip(self);
        await step();
        expect(whoHeard('update')).toEqual(IN_ORDER);
        heard = [];
        self.inventory = { bag: [], worn: {} };
        self.buffs = {};
        await step({}, TICK_RATE);
        expect(new Set(heard.map(([who]) => who))).toEqual(new Set(['actor']));
    });

    it('stops within a moment too, if one before it takes it away', async () => {
        const { self, step } = setup('friend');
        for (const buff of ['thief', 'first', 'second']) giveBuff(content, self, buff, self.id);
        await step();
        expect(whoHeard('update')).toEqual(['second buff']);
    });

    it('stays silent without what it needs', async () => {
        await fight((self) => equip(self, ['needy']));
        expect(heard.map(([who]) => who)).not.toContain('needy');
    });
});

describe('the dead', () => {
    it('hear nothing, but their buffs hear the hit that killed them', async () => {
        const { self, step } = setup('hero', 'burner');
        equip(self);
        self.health = 1;
        for (let i = 0; i < TICK_RATE && self.health > 0; i++) await step();
        expect(self.health).toBe(0);
        expect(whoHeard('hitTaken').slice(-2)).toEqual(['first buff', 'second buff']);
        heard = [];
        await step({}, TICK_RATE);
        expect(heard).toEqual([]);
    });
});

it('counts what a buff does as whoever gave it', async () => {
    const { self, enemy, step } = setup('hero', 'dummy');
    giveBuff(content, enemy!, 'curse', self.id);
    await step({ skill: 0 });
    expect(enemy!.health).toBe(0);
    expect(whoHeard('kill')).toEqual(['actor']);
});

describe('chains', () => {
    it('end between two that hit back whenever they are hit', async () => {
        const { self, enemy, step } = setup('spikyHero', 'spiky');
        await step({ skill: 0 });
        // The jab, what that hit back with, and one more answer to that.
        expect(self.health).toBe(100 - 1);
        expect(enemy!.health).toBe(100 - 10 - 1);
        expect(whoHeard('hitTaken')).toEqual(['spikyHero']);
        // Both listen again afterwards.
        await step();
        await step({ skill: 0 });
        expect(self.health).toBe(100 - 2);
    });

    it('end for one that follows all of its hits with another', async () => {
        const { enemy, step } = setup('vengeful', 'dummy');
        await step({ skill: 0 });
        expect(enemy!.health).toBe(100 - 10 - 1);
        expect(heard).toEqual([['vengeful', 'anyHit']]);
    });
});

it('tells of hits that reactions deal only those who ask for any hit', async () => {
    const { self, step } = setup('hero', 'dummy');
    giveBuff(content, self, 'echo', self.id);
    await step({ skill: 0 });
    expect([whoHeard('hit').length, whoHeard('anyHit').length]).toEqual([1, 2]);
});
