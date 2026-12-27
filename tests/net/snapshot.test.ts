import { describe, expect, it } from 'vitest';
import { createReader, createWriter } from '../../src/net/bytes.ts';
import type { Snapshot, TimedEvent } from '../../src/net/snapshot.ts';
import { createSnapshotDecoder, createSnapshotEncoder } from '../../src/net/snapshot.ts';
import { defineAffix } from '../../src/sim/affixes.ts';
import { ACTOR_FIELDS } from '../../src/sim/actorFields.ts';
import { giveBuff, takeBuff } from '../../src/sim/buffs.ts';
import { chase } from '../../src/sim/ai.ts';
import { EMPTY_COLLECTION } from '../../src/sim/collection.ts';
import type { Content } from '../../src/sim/content.ts';
import type { AffixState, Item } from '../../src/sim/items.ts';
import { removeEntities, spawnEntity } from '../../src/sim/entities.ts';
import { UNKNOWN_KIND } from '../../src/sim/loot.ts';
import { createSimulation } from '../../src/sim/simulation.ts';
import type { Actor } from '../../src/sim/world.ts';
import { createWorld, spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';
import { createUsed } from '../support/usedActor.ts';

const body = { radius: 0.5, acceleration: 40, maxHealth: 30 };
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, maxHealth: 3000, team: 'players', moveSpeed: 7, skills: ['swing'] },
        grunt: { ...body, team: 'monsters', moveSpeed: 4.5, skills: ['claw'], think: chase },
    },
    skills: {
        swing: {
            windup: 0.08,
            recovery: 0.24,
            cooldown: 0.2,
            moveFactor: 0.7,
            area: { range: 3, arc: Math.PI },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 7);
            },
        },
        claw: {
            windup: 0.5,
            recovery: 0.7,
            moveFactor: 0,
            area: { range: 1.7, arc: 1 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 3.3);
            },
        },
    },
    spawner: { kind: 'grunt', interval: 0.02, limit: 150, minDistance: 8 },
    affixes: {
        tally: defineAffix<AffixState & { count: number; seen: number[] }>({
            name: 'of the Tally',
            kind: 'suffix',
            family: 'tally',
            rollsOn: { hands: 'any' },
            tiers: [{ level: 1, min: 1, max: 1 }],
            state: { count: 0, seen: [] },
            describe: (value) => `Counts by ${value}`,
        }),
    },
};

/** Fights a swarm, and hands over every snapshot as sent and as received. */
async function fight(
    seconds: number,
    check: (sent: Snapshot, received: Snapshot, bytes: number) => void,
) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const encode = createSnapshotEncoder(hero.id);
    const decode = createSnapshotDecoder();
    let events: TimedEvent[] = [];
    for (let i = 1; i <= seconds * 60; i++) {
        const move = { x: Math.sin(i / 50), y: Math.cos(i / 70) };
        const aim = {
            x: hero.position.x + Math.sin(i / 20),
            y: hero.position.y + Math.cos(i / 20),
        };
        for (const event of await simulation.step(new Map([[hero.id, { move, aim, skill: 0 }]]))) {
            events.push({ tick: world.tick, event });
        }
        if (i % 2 === 1) continue;
        const { tick, actors, plainEntities } = world;
        const sent = { tick, paused: false, ack: i, actors, plainEntities, drops: [], events };
        const bytes = encode(sent);
        check(sent, decode(bytes), bytes.length);
        events = [];
    }
}

const turnBetween = (a: number, b: number) =>
    Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

it('bytes read back as written', () => {
    const writer = createWriter();
    const uints = [0, 1, 127, 128, 300, 2 ** 31, 2 ** 32 - 1];
    const ints = [0, -1, 1, 63, -64, 64, 5000, -5000, 2 ** 30 - 1, -(2 ** 30)];
    const floats = [0, -0, 0.1, -1e300, Math.PI];
    const text = 'höpö '.repeat(100);
    for (const value of uints) writer.uint(value);
    for (const value of ints) writer.int(value);
    for (const value of floats) writer.float(value);
    writer.text(text);
    const reader = createReader(writer.finish());
    expect(uints.map(() => reader.uint())).toEqual(uints);
    expect(ints.map(() => reader.int())).toEqual(ints);
    expect(floats.map(() => reader.float())).toEqual(floats);
    expect(reader.text()).toBe(text);
});

it('bytes say which of a list are chosen, however long it is', () => {
    const choices = [[], [0], [6, 7], [31, 32, 33], [0, 13, 14, 200], [...Array(100).keys()]];
    const writer = createWriter();
    for (const positions of choices) writer.chosen(positions);
    const reader = createReader(writer.finish());
    expect(choices.map(() => reader.chosen())).toEqual(choices);
});

describe('snapshots', () => {
    it('tell players all of their own character that they are meant to hear, and nothing else', () => {
        const world = createWorld();
        const plain = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const { id, kind } = plain;
        const used: Actor = { ...structuredClone(plain), ...createUsed() };
        // Also what is only there now and then, and what looks like nothing.
        const edges: Actor = {
            ...used,
            ...{ facing: -2, experience: 0, ridesOn: 0, carriedBy: 0, swings: 0, sinceDodge: 0 },
            action: { skill: 'swing', elapsed: 0, executed: true, aim: { x: -1, y: -0 }, ally: 0 },
            drag: { velocity: { x: -3, y: 0 }, ticksLeft: 1, along: true },
            barrier: { left: 0, since: 0 },
        };
        const encode = createSnapshotEncoder(id);
        const decode = createSnapshotDecoder();
        const account = {
            ...{ locker: [], scrap: 3, shelves: {}, clothes: {}, paid: {} },
            collection: EMPTY_COLLECTION,
        };
        const isHeard = (name: string) =>
            ['numbers', 'apart'].includes(ACTOR_FIELDS[name as keyof Actor].owner);
        // Each after the other, so that everything comes, changes and goes.
        for (const actor of [plain, used, edges, plain, used]) {
            const accounts = { 9: account };
            const rest = { paused: false, ack: 0, plainEntities: [], drops: [], events: [] };
            const [own] = decode(
                encode({ tick: ++world.tick, actors: [actor], accounts, ...rest }),
            ).actors;
            const heard = Object.entries(actor).filter(([name]) => isHeard(name));
            expect(own).toStrictEqual({ ...Object.fromEntries(heard), id, kind });
        }
    });

    it('keep our own player exact, and others within rounding, without drifting', async () => {
        const worst = { position: 0, facing: 0, health: 0, elapsed: 0 };
        let deaths = 0;
        let most = 0;
        await fight(30, (sent, received) => {
            const { tick, ack, paused } = sent;
            expect(received).toMatchObject({ tick, ack, paused });
            expect(received.actors[0]).toEqual(sent.actors[0]);

            const others = new Map(received.actors.map((actor) => [actor.id, actor]));
            const discrete = (actors: Snapshot['actors']) =>
                actors.map(({ id, kind, health, action }) =>
                    [id, kind, health > 0, action?.skill, action?.executed].join(),
                );
            expect(discrete(received.actors).sort()).toEqual(discrete(sent.actors).sort());
            for (const actor of sent.actors) {
                const other = others.get(actor.id);
                if (!other) throw new Error('Missing actor');
                const note = (name: keyof typeof worst, difference: number) =>
                    (worst[name] = Math.max(worst[name], Math.abs(difference)));
                note('position', other.position.x - actor.position.x);
                note('position', other.position.y - actor.position.y);
                note('facing', turnBetween(other.facing, actor.facing));
                note('health', other.health - actor.health);
                note('elapsed', (other.action?.elapsed ?? 0) - (actor.action?.elapsed ?? 0));
            }
            deaths += received.events.filter(({ event }) => event.type === 'death').length;
            most = Math.max(most, received.actors.length);
        });
        expect(worst.position).toBeLessThan(0.002);
        expect(worst.facing).toBeLessThan(0.013);
        expect(worst.health).toBeLessThan(0.07);
        expect(worst.elapsed).toBeLessThan(0.04);
        // Make sure this covered actors coming and going.
        expect(deaths).toBeGreaterThan(20);
        expect(most).toBeGreaterThan(100);
    }, 20_000);

    it('stay small with 150 monsters around', async () => {
        const sizes: number[] = [];
        await fight(15, (sent, _received, bytes) => {
            if (sent.actors.length >= 140) sizes.push(bytes);
        });
        expect(sizes.length).toBeGreaterThan(100);
        // At 30 snapshots per second, this is 60 kB/s.
        expect(sizes.reduce((sum, size) => sum + size, 0) / sizes.length).toBeLessThan(2000);
    }, 20_000);

    it('say which way a dodge goes, our own and those of others, also as it bends and ends', () => {
        const world = createWorld();
        const actors = [0, 1].map((x) => spawnActor(world, content, 'hero', { x, y: 0 }));
        const encode = createSnapshotEncoder(actors[0]?.id ?? 0);
        const decode = createSnapshotDecoder();
        const [skill = ''] = Object.keys(content.skills);
        for (const heading of [undefined, 0, Math.PI, 3.3, 6.28, undefined]) {
            for (const actor of actors)
                actor.action = {
                    ...{ skill, elapsed: 5, executed: true, aim: { x: 0, y: 0 } },
                    ...(heading !== undefined && { heading }),
                };
            world.tick++;
            const { tick } = world;
            const rest = { paused: false, ack: 0, plainEntities: [], drops: [], events: [] };
            const received = decode(encode({ tick, actors: world.actors, ...rest })).actors;
            expect(received).toHaveLength(2);
            for (const { action } of received) {
                if (heading === undefined) expect(action).not.toHaveProperty('heading');
                else expect(turnBetween(action?.heading ?? NaN, heading)).toBeLessThan(0.02);
            }
        }
    });

    it('say which ally our own skill is aimed at', () => {
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const encode = createSnapshotEncoder(hero.id);
        const decode = createSnapshotDecoder();
        const [skill = ''] = Object.keys(content.skills);
        for (const ally of [undefined, 0, 7, undefined]) {
            const aimed = ally !== undefined && { ally };
            hero.action = { skill, elapsed: 5, executed: false, aim: { x: 0, y: 0 }, ...aimed };
            world.tick++;
            const rest = { paused: false, ack: 0, plainEntities: [], drops: [], events: [] };
            const [own] = decode(
                encode({ tick: world.tick, actors: world.actors, ...rest }),
            ).actors;
            expect(own?.action?.ally).toBe(ally);
        }
    });

    it('carry labels, our own and those of others, until they are removed', () => {
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const grunt = spawnActor(world, content, 'grunt', { x: 1, y: 0 });
        const encode = createSnapshotEncoder(hero.id);
        const decode = createSnapshotDecoder();
        const labels = () => {
            world.tick++;
            const { actors } = decode(
                encode({
                    tick: world.tick,
                    paused: false,
                    ack: 0,
                    actors: world.actors,
                    plainEntities: [],
                    drops: [],
                    events: [],
                }),
            );
            return actors.map(({ label }) => label);
        };
        expect(labels()).toEqual([undefined, undefined]);
        grunt.label = '12 dps';
        expect(labels()).toEqual([undefined, '12 dps']);
        hero.label = 'hö';
        expect(labels()).toEqual(['hö', '12 dps']);
        expect(labels()).toEqual(['hö', '12 dps']);
        delete hero.label;
        delete grunt.label;
        expect(labels()).toEqual([undefined, undefined]);
    });

    it('carry ties, and only when they change', () => {
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const encode = createSnapshotEncoder(hero.id);
        const decode = createSnapshotDecoder();
        const send = () => {
            const { actors, ties } = world;
            const rest = { paused: false, ack: 0, plainEntities: [], drops: [], events: [] };
            const bytes = encode({ tick: ++world.tick, actors, ...(ties && { ties }), ...rest });
            return { size: bytes.length, ties: decode(bytes).ties };
        };
        expect(send().ties).toEqual([]);
        const ends = { from: { actor: hero.id }, to: { spot: { x: 1.5, y: -2 } } };
        world.ties = [{ id: 7, kind: 'rope', owner: hero.id, ...ends, since: 1, until: 90 }];
        const first = send();
        expect(first.ties).toEqual(world.ties);
        const second = send();
        expect(second.ties).toEqual(world.ties);
        expect(second.size).toBeLessThan(first.size);
        world.ties = [];
        expect(send().ties).toEqual([]);
    });

    it('carry barriers, and our own worn resistances exactly', () => {
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const grunt = spawnActor(world, content, 'grunt', { x: 1, y: 0 });
        const encode = createSnapshotEncoder(hero.id);
        const decode = createSnapshotDecoder();
        const send = () => {
            world.tick++;
            return decode(
                encode({
                    tick: world.tick,
                    paused: false,
                    ack: 0,
                    actors: world.actors,
                    plainEntities: [],
                    drops: [],
                    events: [],
                }),
            ).actors;
        };
        const [ownBefore, otherBefore] = send();
        expect(ownBefore?.barrier).toBeUndefined();
        expect(otherBefore?.barrier).toBeUndefined();
        hero.barrier = { left: 12.3, since: 4 };
        hero.ablation = { cold: { lost: 2.5, since: 3 } };
        grunt.barrier = { left: 7.3, since: 4 };
        const [own, other] = send();
        expect(own?.barrier).toEqual(hero.barrier);
        expect(own?.ablation).toEqual(hero.ablation);
        expect(other?.barrier?.left).toBeCloseTo(7.3, 0);
        expect(other?.ablation).toBeUndefined();
        delete hero.barrier;
        delete hero.ablation;
        delete grunt.barrier;
        const [ownAfter, otherAfter] = send();
        expect(ownAfter?.barrier).toBeUndefined();
        expect(ownAfter?.ablation).toBeUndefined();
        expect(otherAfter?.barrier).toBeUndefined();
    });

    it('carry buffs, ours exactly and those of others by their stacks', () => {
        const buffs = { slow: {}, cards: { maxStacks: 5 } };
        const buffed: Content = { ...content, buffs };
        const world = createWorld();
        const hero = spawnActor(world, buffed, 'hero', { x: 0, y: 0 });
        const grunt = spawnActor(world, buffed, 'grunt', { x: 1, y: 0 });
        const encode = createSnapshotEncoder(hero.id);
        const decode = createSnapshotDecoder();
        const receive = () => {
            const { tick, actors } = world;
            world.tick++;
            const sent = {
                tick,
                paused: false,
                ack: 0,
                actors,
                plainEntities: [],
                drops: [],
                events: [],
            };
            return decode(encode(sent)).actors;
        };
        giveBuff(buffed, hero, 'cards', hero.id, { stacks: 3 });
        giveBuff(buffed, grunt, 'cards', hero.id, { stacks: 2 });
        giveBuff(buffed, grunt, 'slow', hero.id);
        grunt.stamina = 12.5;
        for (let i = 0; i < 2; i++) {
            const [own, other] = receive();
            expect(own?.buffs).toEqual(hero.buffs);
            expect(other?.buffs).toMatchObject({ cards: { stacks: 2 }, slow: { stacks: 1 } });
            expect(other?.stamina).toBe(12.5);
        }
        takeBuff(hero, 'cards', 1);
        takeBuff(grunt, 'cards');
        delete grunt.stamina;
        const [own, other] = receive();
        expect(own?.buffs).toEqual(hero.buffs);
        expect(Object.keys(other?.buffs ?? {})).toEqual(['slow']);
        expect(other).not.toHaveProperty('stamina');
    });

    it('carry entities that are not actors exactly, and only when something about them changes', () => {
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const encode = createSnapshotEncoder(hero.id);
        const decode = createSnapshotDecoder();
        const receive = () => {
            const { tick, actors, plainEntities } = world;
            world.tick++;
            return decode(
                encode({
                    tick,
                    paused: false,
                    ack: 0,
                    actors,
                    plainEntities,
                    drops: [],
                    events: [],
                }),
            ).plainEntities;
        };
        expect(receive()).toEqual([]);
        const stone = spawnEntity(world, { kind: 'stone', position: { x: 1 / 3, y: -Math.PI } });
        spawnEntity(world, { kind: 'portal', position: { x: 5, y: 1000.1 }, turn: 1 / 3 });
        const received = receive();
        expect(received).toEqual(world.plainEntities);
        // The very same list, so that clients can tell that nothing happened.
        expect(receive()).toBe(received);

        removeEntities(world, ({ id }) => id === stone.id);
        spawnEntity(world, { kind: 'stone', position: { x: 2, y: 2 } });
        expect(receive()).toEqual(world.plainEntities);
        world.plainEntities = world.plainEntities.map((entity) => ({ ...entity, kind: 'moved' }));
        expect(receive()).toEqual(world.plainEntities);
    });

    it('carry drops and the own inventory exactly, and what others wear', () => {
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const other = spawnActor(world, content, 'hero', { x: 2, y: 0 });
        const encode = createSnapshotEncoder(hero.id);
        const decode = createSnapshotDecoder();
        const receive = () => {
            const { tick, actors, plainEntities, drops } = world;
            world.tick++;
            return decode(
                encode({ tick, paused: false, ack: 0, actors, plainEntities, drops, events: [] }),
            );
        };
        const hat = { id: 50, kind: 'hat' };
        const spear = { id: 51, kind: 'spear' };
        hero.inventory = {
            bag: [{ item: { id: 52, kind: 'boots' }, x: 3, y: 1, turns: 1 }],
            worn: { head: hat },
            held: { id: 53, kind: 'belt' },
        };
        other.inventory = {
            bag: [{ item: { id: 54, kind: 'boots' }, x: 0, y: 0, turns: 0 }],
            worn: { main: spear, off: spear },
        };
        world.drops = [
            {
                id: 60,
                item: { id: 60, kind: 'hat' },
                position: { x: 1 / 3, y: -2 },
                from: { x: 0, y: 0 },
                droppedAt: 4,
            },
            {
                id: 61,
                item: { id: 61, kind: 'cape' },
                position: { x: 5, y: 1000.1 },
                from: { x: 4, y: 1001 },
                droppedAt: 7,
                owner: hero.id,
                freeAt: 900,
            },
        ];
        const first = receive();
        expect(first.drops).toEqual(world.drops);
        const [own, seen] = first.actors;
        expect(own?.inventory).toEqual(hero.inventory);
        // Nobody else hears what is in their bag.
        expect(seen?.inventory).toEqual({ bag: [], worn: other.inventory.worn });

        const second = receive();
        expect(second.drops).toBe(first.drops);
        expect(second.actors[0]?.inventory).toBe(own?.inventory);
        world.drops = world.drops.slice(1);
        hero.inventory = { bag: [], worn: {} };
        other.inventory = { bag: [], worn: {} };
        const third = receive();
        expect(third.drops).toEqual(world.drops);
        expect(third.actors[0]?.inventory).toEqual(hero.inventory);
        expect(third.actors[1]).not.toHaveProperty('inventory');
    });

    it('say who players are, and only when that changes', () => {
        const world = createWorld(1);
        const who = { name: 'Wren \u{1f98a}', body: 'tall', gender: 'nonbinary' } as const;
        const hero = Object.assign(spawnActor(world, content, 'hero', { x: 0, y: 0 }), who);
        const other = Object.assign(spawnActor(world, content, 'hero', { x: 2, y: 0 }), who);
        const plain = spawnActor(world, content, 'hero', { x: 4, y: 0 });
        const encode = createSnapshotEncoder(hero.id);
        const decode = createSnapshotDecoder();
        const receive = () => {
            const { tick, actors } = world;
            const its = { actors, plainEntities: [], drops: [], events: [] };
            const bytes = encode({ tick, paused: false, ack: 0, ...its });
            return { bytes: bytes.length, actors: decode(bytes).actors };
        };
        const first = receive();
        expect(first.actors[0]).toMatchObject(who);
        expect(first.actors[1]).toMatchObject(who);
        for (const part of ['name', 'body', 'gender'])
            expect(first.actors[2]).not.toHaveProperty(part);
        const quiet = receive();
        expect(quiet.actors).toEqual(first.actors);

        const next = { name: 'Ash', body: 'small', gender: 'male' } as const;
        for (const one of [hero, other, plain]) Object.assign(one, next);
        const changed = receive();
        for (const actor of changed.actors) expect(actor).toMatchObject(next);
        expect(changed.bytes).toBeGreaterThan(quiet.bytes);
        for (const one of [hero, other] as { body?: string; gender?: string }[]) {
            delete one.body;
            delete one.gender;
        }
        for (const actor of receive().actors.slice(0, 2)) {
            expect(actor.name).toBe('Ash');
            expect(actor).not.toHaveProperty('body');
        }
    });

    it('carry what items rolled, but nothing that their affixes remember', () => {
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const other = spawnActor(world, content, 'hero', { x: 2, y: 0 });
        const encode = createSnapshotEncoder(hero.id);
        const decode = createSnapshotDecoder();
        const receive = () => {
            const { tick, actors, plainEntities, drops } = world;
            world.tick++;
            return decode(
                encode({ tick, paused: false, ack: 0, actors, plainEntities, drops, events: [] }),
            );
        };
        const affixes = [
            { id: 'honed', value: 3 },
            { id: 'ofPlanting', value: 8 },
            { id: 'tally', value: 1 },
        ];
        const counted = (count: number, seen: number[], version: number) => ({
            version,
            affixes: { tally: { count, seen } },
        });
        const gloves: Item = { id: 50, kind: 'gloves', level: 4, affixes, name: 'Brine Grasp' };
        // Old items have none of it, and stay as they are.
        const hat = { id: 51, kind: 'hat' };
        hero.inventory = { bag: [{ item: hat, x: 0, y: 0, turns: 0 }], worn: { hands: gloves } };
        hero.pace = { still: 12, moved: 30, sinceRest: 42 };
        hero.sinceDodge = 4;
        hero.inGroup = true;
        other.inventory = {
            bag: [],
            worn: {
                hands: { id: 52, kind: 'gloves', level: 2, affixes, state: counted(1, [9], 1) },
            },
        };
        const dropped = { id: 53, kind: 'boots', level: 1, affixes, state: counted(1, [4], 1) };
        world.drops = [
            { id: 53, item: dropped, position: { x: 1, y: 1 }, from: { x: 0, y: 0 }, droppedAt: 1 },
        ];
        const first = receive();
        const [own, seen] = first.actors;
        expect(own).toEqual(hero);
        expect(first.drops).toEqual([
            { ...world.drops[0], item: { id: 53, kind: 'boots', level: 1, affixes } },
        ]);
        expect(seen?.inventory?.worn.hands).toEqual({ id: 52, kind: 'gloves', level: 2, affixes });

        gloves.state = counted(1, [7], 1);
        expect(receive().actors[0]?.inventory?.worn.hands).toBe(own?.inventory?.worn.hands);
        // Nor with the rest of the inventory.
        hero.inventory = { ...hero.inventory, bag: [] };
        expect(receive().actors[0]?.inventory?.worn.hands).toEqual({
            ...{ id: 50, kind: 'gloves', level: 4, affixes, name: 'Brine Grasp' },
        });
        const quiet = encode({
            tick: world.tick,
            paused: false,
            ack: 0,
            actors: world.actors,
            plainEntities: world.plainEntities,
            drops: world.drops,
            events: [],
        });
        expect(quiet.length).toBeLessThan(12);
    });

    it('carry an unidentified unique as only its id and shape, and all of it once identified', () => {
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const encode = createSnapshotEncoder(hero.id);
        const decode = createSnapshotDecoder();
        const send = () => {
            const { tick, actors, plainEntities, drops } = world;
            world.tick++;
            return encode({
                tick,
                paused: false,
                ack: 0,
                actors,
                plainEntities,
                drops,
                events: [],
            });
        };
        const thermos = {
            id: 70,
            kind: 'crackedThermos',
            level: 3,
            affixes: [{ id: 'honed', value: 2 }],
        };
        const lying = { position: { x: 1, y: 2 }, from: { x: 0, y: 0 }, droppedAt: 5 };
        world.drops = [{ id: 70, item: thermos, ...lying, unidentified: { shape: ['#.', '##'] } }];
        const bytes = send();
        const text = new TextDecoder().decode(bytes);
        for (const secret of ['crackedThermos', 'honed', 'level'])
            expect(text).not.toContain(secret);
        const [unknown] = decode(bytes).drops;
        expect(unknown).toEqual({
            id: 70,
            item: { id: 70, kind: UNKNOWN_KIND },
            ...lying,
            unidentified: { shape: ['#.', '##'] },
        });

        // Discovered, it is sent again as it is.
        world.drops = [{ id: 70, item: thermos, ...lying }];
        expect(decode(send()).drops).toEqual(world.drops);
    });

    it('are next to nothing when nothing happens', () => {
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        for (let i = 0; i < 100; i++) spawnActor(world, content, 'grunt', { x: i / 10, y: 3 });
        const encode = createSnapshotEncoder(hero.id);
        for (let i = 0; i < 100; i++)
            spawnEntity(world, { kind: 'stone', position: { x: i, y: 0 } });
        const { actors, plainEntities } = world;
        const snapshot = {
            tick: 1,
            paused: false,
            ack: 1,
            actors,
            plainEntities,
            drops: [],
            events: [],
        };
        encode(snapshot);
        expect(encode({ ...snapshot, tick: 3 }).length).toBeLessThan(12);
    });
});

it('says how fast time passes, and whether it does', () => {
    const [encode, decode] = [createSnapshotEncoder(1), createSnapshotDecoder()];
    const rest = { tick: 1, ack: 0, actors: [], plainEntities: [], drops: [], events: [] };
    expect(decode(encode({ ...rest, paused: false }))).not.toHaveProperty('speed');
    expect(decode(encode({ ...rest, paused: false, speed: 0.02 }))).toMatchObject({ speed: 0.02 });
    expect(decode(encode({ ...rest, paused: false, speed: 3 }))).toMatchObject({
        paused: false,
        speed: 3,
    });
    expect(decode(encode({ ...rest, paused: true, speed: 3 }))).toMatchObject({ paused: true });
});
