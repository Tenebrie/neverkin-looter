import { setImmediate } from 'node:timers/promises';
import { beforeEach, describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content } from './content.ts';
import type { BodyDef } from './items.ts';
import type { Host } from './simulation.ts';
import { createSimulation } from './simulation.ts';
import type { ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

// Content is code, and may throw. Then only what it was about to do is lost.

const fail = (what: string) => () => {
    throw new Error(what);
};
const slot = { at: { x: 0, y: 0 }, size: { width: 1, height: 1 }, takes: 'trinket' };
const body: BodyDef = {
    slots: [
        { ...slot, name: 'a', label: 'A' },
        { ...slot, name: 'b', label: 'B' },
    ],
    size: { width: 2, height: 1 },
};
const trinket = { wornOn: 'trinket', shape: ['#'], icon: '', name: '' } as const;
const fighter = { radius: 0.5, acceleration: 1000, maxHealth: 1000, skills: ['jab'] };
const hero = (wears: string[] = []): ActorDef => ({
    ...fighter,
    ...{ team: 'players', moveSpeed: 6, body, wears },
});
const monster: ActorDef = { ...fighter, team: 'monsters', moveSpeed: 0, skills: [] };

/** How often a hook ran after the one that throws. */
let heard = 0;

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        plain: hero(),
        itemHit: hero(['badHit', 'good']),
        itemUpdate: hero(['badUpdate']),
        selfUpdate: { ...hero(), replay: { update: fail('updateSelf') } },
        changer: { ...hero(), skills: ['change'] },
        dummy: monster,
        hurt: { ...monster, react: { damaged: fail('onHurt') } },
        update: { ...monster, react: { update: fail('update') } },
        think: { ...monster, think: fail('think') },
    },
    items: {
        badHit: { ...trinket, react: { hit: fail('item hit') } },
        good: { ...trinket, react: { hit: () => void heard++ } },
        badUpdate: { ...trinket, react: { update: fail('item update') } },
    },
    buffs: {
        onHit: { react: { hitTaken: fail('buff onHit') } },
        update: { react: { pulse: fail('buff update') } },
        onEnd: { seconds: 1 / TICK_RATE, replay: { end: fail('buff onEnd') } },
        think: { think: fail('buff think') },
    },
    skills: {
        jab: {
            ...{ windup: 0, recovery: 1 / TICK_RATE, moveFactor: 1 },
            area: { range: 3, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
        change: {
            ...{ windup: 0, recovery: 1 / TICK_RATE, moveFactor: 1 },
            area: { range: 3, arc: Math.PI * 2 },
            changeSelf: fail('changeSelf'),
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
    },
};

beforeEach(() => {
    heard = 0;
});

function setup(kind: string, foe: string, buff?: string, given: Partial<Host> = {}) {
    const errors: string[] = [];
    const world = createWorld(1);
    const host: Host = {
        settle: () => setImmediate(),
        onError: (error) => errors.push((error as Error).message),
        onDisagreement: strictHost.onDisagreement,
        ...given,
    };
    const simulation = createSimulation(content, world, host);
    const player = spawnActor(world, content, kind, { x: 0, y: 0 });
    const enemy = spawnActor(
        world,
        content,
        foe,
        { x: 1, y: 0 },
        buff ? { buffs: { [buff]: 1 } } : {},
    );
    // Comes last, so that it only moves if the tick goes on after the others.
    const walker = spawnActor(world, content, 'plain', { x: 0, y: 9 });
    const input: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 }, skill: 0 };
    const walk: ActorInput = { move: { x: 1, y: 0 }, aim: { x: 1, y: 9 } };
    const step = () =>
        simulation.step(
            new Map([
                [player.id, input],
                [walker.id, walk],
            ]),
        );
    return { errors, world, enemy, walker, step };
}

describe('an error in content', () => {
    it.each([
        ['itemHit', 'dummy', undefined, 'item hit'],
        ['itemUpdate', 'dummy', undefined, 'item update'],
        ['plain', 'hurt', undefined, 'onHurt'],
        ['plain', 'update', undefined, 'update'],
        ['plain', 'think', undefined, 'think'],
        ['plain', 'dummy', 'onHit', 'buff onHit'],
        ['plain', 'dummy', 'update', 'buff update'],
        ['plain', 'dummy', 'onEnd', 'buff onEnd'],
        ['plain', 'dummy', 'think', 'buff think'],
        ['selfUpdate', 'dummy', undefined, 'updateSelf'],
        ['changer', 'dummy', undefined, 'changeSelf'],
    ])(
        'of %s against %s with %s is reported, and the game goes on',
        async (kind, foe, buff, what) => {
            const { errors, world, walker, step } = setup(kind, foe, buff);
            for (let i = 0; i < TICK_RATE / 2; i++) await step();
            expect(errors.length).toBeGreaterThan(0);
            expect(new Set(errors)).toEqual(new Set([what]));
            expect(world.tick).toBe(TICK_RATE / 2);
            expect(walker.position.x).toBeGreaterThan(1);
        },
    );

    it('costs neither the hit that set it off nor what others make of it', async () => {
        const { enemy, errors, step } = setup('itemHit', 'dummy');
        await step();
        expect(enemy.health).toBe(990);
        expect(errors).toEqual(['item hit']);
        expect(heard).toBe(1);
    });

    it('stays loud for a host that throws it', async () => {
        const { step } = setup('plain', 'think', undefined, { onError: strictHost.onError });
        await expect(step()).rejects.toThrow('think');
    });

    it('leaves the same world behind every time', async () => {
        const play = async () => {
            const { world, step } = setup('changer', 'update', 'onHit');
            for (let i = 0; i < TICK_RATE; i++) await step();
            return world;
        };
        expect(await play()).toEqual(await play());
    });
});
