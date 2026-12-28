import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Frame, Session } from '../../src/client/session.ts';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import type { Summary } from '../../src/net/meter.ts';
import { createMeter } from '../../src/net/meter.ts';
import { createSnapshotDecoder } from '../../src/net/snapshot.ts';
import { createGame } from '../../src/server/game.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import type { Disagreement } from '../../src/sim/combat.ts';
import { TICK_RATE } from '../../src/sim/config.ts';
import type { ActorDef, Content, DamageTypeDef } from '../../src/sim/content.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import type { ActorInput, Vec2 } from '../../src/sim/world.ts';
import type { HarmfulType } from '../../src/sim/stats.ts';
import { HARMFUL_TYPES } from '../../src/sim/stats.ts';
import { createRng, getNextFloat } from '../../src/sim/rng.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const SPEED = 6;
const still: Vec2 = { x: 0, y: 0 };
const body = { radius: 0.5, acceleration: 60, maxHealth: 30 };
const hero: ActorDef = {
    ...body,
    team: 'players',
    moveSpeed: SPEED,
    skills: ['swing', 'grenade', 'mortar', 'toss', 'pulse', 'draw', 'gallop', 'lob', 'arrow'],
    secondary: 'play',
    dodge: 'roll',
};
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...hero, respawnTime: 1 },
        dummy: { ...body, team: 'monsters', moveSpeed: 0, skills: [] },
        // The same as a biter, all the time.
        nibbler: {
            ...body,
            team: 'monsters',
            moveSpeed: 0,
            skills: ['nibble'],
            think: (_world, _content, actor) => ({ move: still, aim: actor.position, skill: 0 }),
        },
        // Claws everything around it, over and over.
        biter: {
            ...body,
            team: 'monsters',
            moveSpeed: 0,
            skills: ['claw'],
            think: (_world, _content, actor) => ({ move: still, aim: actor.position, skill: 0 }),
        },
    },
    buffs: {
        card: { maxStacks: 5 },
        shuffling: { seconds: 0.7, replay: { end: (self) => self.give('card') } },
        marked: { seconds: 0.3, burstsInto: 'burst' },
    },
    skills: {
        burst: {
            windup: 0,
            recovery: 0,
            moveFactor: 1,
            area: { range: 1, arc: Math.PI * 2 },
            outlivesUser: true,
            execute(ctx) {
                ctx.explode(ctx.aim, 2, 1);
            },
        },
        draw: {
            windup: 0.1,
            recovery: 0.2,
            moveFactor: 1,
            area: { range: 1, arc: Math.PI },
            changeSelf(self) {
                self.give('card', self.random() < 0.5 ? 1 : 2);
                if (self.stacksOf('shuffling') === 0) self.give('shuffling');
            },
            execute() {},
        },
        play: {
            windup: 0.1,
            recovery: 0.1,
            moveFactor: 1,
            area: { range: 1, arc: Math.PI },
            canUse: (self) => self.stacksOf('card') > 0,
            changeSelf: (self) => self.take('card'),
            execute(ctx) {
                ctx.explode(ctx.aim, ctx.stacks.card ?? 0, 1);
            },
        },
        lob: {
            windup: 0.2,
            recovery: 0.1,
            moveFactor: 1,
            followsAim: true,
            area: { range: 1, arc: Math.PI },
            execute(ctx) {
                ctx.explode(ctx.aim, 1, 1);
            },
        },
        gallop: {
            windup: 0.05,
            recovery: 0.2,
            moveFactor: 1,
            area: { range: 1, arc: Math.PI },
            carries: { by: 'dash', speed: () => SPEED, steering: { by: 'aim', speed: 2 } },
            channel: {
                every: 0.1,
                pay(self) {
                    const canPay = self.stacksOf('card') > 0;
                    self.take('card', 1);
                    return canPay;
                },
            },
            execute() {},
        },
        roll: {
            windup: 0,
            recovery: 0.3,
            cooldown: 1,
            moveFactor: 1,
            area: { range: 1, arc: Math.PI },
            aimBy: 'movement',
            dodges: 0.2,
            interrupts: true,
            carries: {
                by: 'dash',
                speed: (seconds) => 4 - seconds * 10,
                steering: { by: 'moving', speed: 3 },
            },
            execute() {},
        },
        pulse: {
            windup: 0.1,
            recovery: 0.1,
            cooldown: 0.5,
            moveFactor: 0.5,
            area: { range: 1, arc: Math.PI },
            execute() {},
        },
        toss: {
            windup: 0.1,
            recovery: 5,
            moveFactor: 1,
            area: { range: 1, arc: Math.PI },
            execute(ctx) {
                ctx.explode(ctx.aim, 1, 1);
            },
        },
        mortar: {
            windup: 0.1,
            recovery: 5,
            moveFactor: 0,
            area: { range: 1, arc: Math.PI },
            async execute(ctx) {
                await ctx.telegraph({ x: 5, y: 0 }, 2, 0.5);
                ctx.explode({ x: 5, y: 0 }, 2, 1);
            },
        },
        grenade: {
            windup: 0.1,
            recovery: 5,
            moveFactor: 0,
            area: { range: 1, arc: Math.PI },
            async execute(ctx) {
                const spot = { x: 3, y: 0 };
                for (let size = 1; size <= 3; size++) {
                    ctx.explode(spot, size, size);
                    await ctx.wait(0.3);
                    spot.x += 4;
                }
            },
        },
        nibble: {
            windup: 0.1,
            recovery: 0.25,
            moveFactor: 0,
            area: { range: 2, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 3);
            },
        },
        claw: {
            windup: 0.5,
            recovery: 5,
            moveFactor: 0,
            area: { range: 2, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
        arrow: {
            windup: 0.1,
            recovery: 0.2,
            moveFactor: 1,
            followsAim: true,
            area: { range: 10, arc: Math.PI },
            scales: { damage: 'attack' },
            async execute(ctx) {
                const { position, facing } = ctx.user;
                const start = { ...position };
                const hits = { by: 'projectile', damage: 100, pierces: false } as const;
                let from = start;
                for (let flown = 0.5; flown < 10; flown += 0.5) {
                    const x = start.x + Math.cos(facing) * flown;
                    const at = { x, y: start.y + Math.sin(facing) * flown };
                    const [target] = ctx.opponents(at, 0.3, { from, hits });
                    from = at;
                    if (target) return void ctx.damage(target, 100, { direct: true });
                    await ctx.wait(1 / TICK_RATE);
                }
            },
        },
        swing: {
            windup: 0.1,
            recovery: 0.2,
            moveFactor: 0.5,
            area: { range: 2, arc: Math.PI },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
    },
};

/** Everyone's hits heal allies instead. */
const alive: Content = {
    ...content,
    actors: { ...content.actors, hero: { ...hero, maxHealth: 1000, types: { life: 1 } } },
    damageTypes: {
        ...(Object.fromEntries(
            HARMFUL_TYPES.map((type) => [
                type,
                { name: type, theme: { hot: 0, main: 0, deep: 0 } },
            ]),
        ) as Record<HarmfulType, DamageTypeDef>),
        life: { name: 'Life', theme: { hot: 0, main: 0, deep: 0 }, heals: 0.1 },
    },
};

/** The hero in boots that make it half as fast again. */
const booted: Content = {
    ...content,
    actors: {
        ...content.actors,
        hero: {
            ...hero,
            body: {
                slots: [
                    {
                        name: 'feet',
                        label: 'Feet',
                        takes: 'feet',
                        at: { x: 0, y: 0 },
                        size: { width: 2, height: 2 },
                    },
                ],
                size: { width: 2, height: 2 },
            },
            wears: ['boots'],
        },
    },
    items: {
        boots: {
            name: 'Boots',
            icon: '',
            wornOn: 'feet',
            shape: ['#'],
            stats: { movementSpeed: 0.5 },
        },
    },
};

const ahead: Vec2 = { x: 1000, y: 0 };
const idle: ActorInput = { move: still, aim: ahead };
const right: ActorInput = { move: { x: 1, y: 0 }, aim: ahead };

/** Two connected ends that deliver immediately. */
function createPair(): [Connection, Connection] {
    const handlers = [0, 1].map((): { message: (data: Message) => void; close: () => void } => ({
        message: () => {},
        close: () => {},
    }));
    const end = (own: number): Connection => ({
        send: (data) => handlers[1 - own]?.message(data),
        close: () => handlers.forEach(({ close }) => close()),
        onMessage: (handler) => Object.assign(handlers[own] ?? {}, { message: handler }),
        onClose: (handler) => Object.assign(handlers[own] ?? {}, { close: handler }),
    });
    return [end(0), end(1)];
}

interface Client {
    session: Session;
    input: ActorInput;
    /** Chooses the next input from what was last shown. */
    react?: (shown: Frame) => ActorInput;
    /** Everything shown so far. */
    events: SimEvent[];
    /** Like a hidden tab: messages arrive, but nothing runs. */
    asleep: boolean;
    /** How many ticks behind the server the last frame was. */
    behind: number;
    /** Where each actor was drawn, per frame. */
    drawn: Map<number, Vec2[]>;
    leave(): void;
}

function setup(lag: number, gameContent = content) {
    const disagreements: Disagreement[] = [];
    const game = createGame(gameContent, 'hero', () => 1, {
        ...strictHost,
        onDisagreement: (disagreement) => disagreements.push(disagreement),
    });
    const clients: Client[] = [];

    const join = (): Client => {
        const [near, far] = createPair();
        // Create the session first, so it is listening when the server says welcome.
        const session = createSession(addLag(near, lag), gameContent);
        game.join(far);
        const client: Client = {
            session,
            input: idle,
            events: [],
            asleep: false,
            behind: 0,
            drawn: new Map(),
            leave() {
                near.close();
                clients.splice(clients.indexOf(client), 1);
            },
        };
        clients.push(client);
        return client;
    };

    let frames = 0;
    const run = async (seconds: number) => {
        for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) {
            for (const client of clients) {
                if (client.asleep) continue;
                const { session, input, events, drawn } = client;
                const { paused } = session;
                if (!paused) session.tick(input);
                const shown = session.frame(paused ? 0 : 1 / TICK_RATE, 1);
                events.push(...shown.events);
                if (client.react) client.input = client.react(shown);
                client.behind = game.world.tick - shown.time;
                for (const { id, position } of shown.actors) {
                    drawn.set(id, [...(drawn.get(id) ?? []), { ...position }]);
                }
            }
            await game.tick();
            // Fake timers count whole milliseconds, so alternate to average 60 frames per second.
            frames++;
            vi.advanceTimersByTime(frames % 3 === 0 ? 16 : 17);
        }
    };
    const onServer = (client: Client) => {
        const actor = game.world.actors.find(({ id }) => id === client.session.playerId);
        if (!actor) throw new Error('Not on the server');
        return actor;
    };
    return { game, join, run, onServer, disagreements };
}

const idOf = (client: Client) => client.session.playerId ?? -1;
const lastDrawn = (viewer: Client, id: number) => viewer.drawn.get(id)?.at(-1);
const steps = (positions: Vec2[] = []) =>
    positions.slice(1).map(({ x }, index) => x - (positions[index]?.x ?? x));

/** Makes the uneven lag repeat exactly. */
function seedLag(seed: number) {
    const rng = createRng(seed);
    vi.spyOn(Math, 'random').mockImplementation(() => getNextFloat(rng));
}

beforeEach(() => {
    // Abilities need a real setImmediate to continue.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
    seedLag(1);
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe.each([0, 100, 250])('with %i ms of lag', (lag) => {
    it('ends up with everyone agreeing on positions', async () => {
        const { join, run, onServer } = setup(lag);
        const [a, b] = [join(), join()];
        await run(1);
        a.input = right;
        b.input = { move: { x: -0.5, y: 1 }, aim: ahead };
        await run(1.5);
        a.input = b.input = idle;
        await run(2);
        expect(onServer(a).position.x).toBeGreaterThan(5);
        for (const viewer of [a, b]) {
            for (const player of [a, b]) {
                const shown = lastDrawn(viewer, idOf(player));
                // Our own player is exact. Others are rounded to 1/256 of a unit.
                const digits = viewer === player ? 5 : 2;
                expect(shown?.x).toBeCloseTo(onServer(player).position.x, digits);
                expect(shown?.y).toBeCloseTo(onServer(player).position.y, digits);
            }
        }
    });

    it('moves our own player at once, and never corrects it', async () => {
        const { join, run } = setup(lag);
        const a = join();
        await run(1);
        a.input = right;
        const before = lastDrawn(a, idOf(a))?.x ?? 0;
        await run(1 / TICK_RATE);
        expect(lastDrawn(a, idOf(a))?.x).toBeGreaterThan(before);

        await run(0.5);
        a.drawn.clear();
        await run(2);
        for (const step of steps(a.drawn.get(idOf(a))))
            expect(step).toBeCloseTo(SPEED / TICK_RATE, 6);
    });

    it('moves our own player faster in boots, and never corrects it', async () => {
        const { join, run, onServer } = setup(lag, booted);
        const a = join();
        await run(1);
        a.input = right;
        await run(0.5);
        a.drawn.clear();
        await run(2);
        for (const step of steps(a.drawn.get(idOf(a))))
            expect(step).toBeCloseTo((SPEED * 1.5) / TICK_RATE, 6);
        a.input = idle;
        await run(1);
        expect(lastDrawn(a, idOf(a))?.x).toBeCloseTo(onServer(a).position.x, 5);
    });

    it.each([1, 2, 3, 4, 5, 6, 7, 8])(
        'shows others moving smoothly (lag seed %i)',
        async (seed) => {
            seedLag(seed);
            const { join, run } = setup(lag);
            const [a, b] = [join(), join()];
            await run(1);
            a.input = right;
            await run(1.5);
            b.drawn.clear();
            await run(2);
            const moved = steps(b.drawn.get(idOf(a)));
            expect(moved.length).toBeGreaterThan(100);
            expect(Math.min(...moved)).toBeGreaterThan(0);
            expect(Math.max(...moved)).toBeLessThan((SPEED / TICK_RATE) * 2.5);
        },
    );

    it('shows our own swing at once, and everyone exactly one swing and hit', async () => {
        const { game, join, run } = setup(lag);
        const [a, b] = [join(), join()];
        await run(1);
        const dummy = spawnActor(game.world, content, 'dummy', { x: 1.5, y: 0 });
        await run(0.5);
        const count = (client: Client, type: SimEvent['type']) =>
            client.events.filter((event) => event.type === type).length;

        a.input = { ...idle, skill: 0 };
        await run(1 / TICK_RATE);
        a.input = idle;
        await run(0.1);
        expect(count(a, 'skill')).toBe(1);
        await run(1.5);
        expect(dummy.health).toBe(20);
        for (const client of [a, b]) {
            expect(count(client, 'skill')).toBe(1);
            expect(count(client, 'hit')).toBe(1);
        }
    });

    it('heals an ally who runs past an enemy, where we saw them, and shows it at once', async () => {
        const { game, join, run, onServer } = setup(lag, alive);
        const [a, b] = [join(), join()];
        await run(1);
        const dummy = spawnActor(game.world, alive, 'dummy', { x: 1.7, y: 0 });
        onServer(a).position = { x: 0, y: 0 };
        onServer(b).position = { x: 3, y: -2.5 };
        onServer(b).health = 500;
        await run(1);
        const id = idOf(b);
        b.input = { move: { x: 0, y: 1 }, aim: ahead };
        await run(0.3);
        // Aims at them as they are drawn, up to the shot.
        a.react = ({ actors }) => {
            const seen = actors.find((actor) => actor.id === id);
            return { ...idle, aim: { ...(seen?.position ?? still) }, ally: id, skill: 8 };
        };
        await run(0.05);
        const { react } = a;
        a.react = (shown) => {
            const { move, aim } = react?.(shown) ?? idle;
            return { move, aim, ally: id };
        };
        const count = (client: Client) =>
            client.events.filter((event) => event.type === 'heal' && event.target === id).length;
        // Our own shot flies on our screen, whatever the lag.
        await run(0.55);
        const early = count(a);
        await run(1.5);
        expect([early, count(a), count(b)]).toEqual([1, 1, 1]);
        expect(onServer(b).health).toBe(510);
        expect(dummy.health).toBe(30);
    });

    it('cools a held skill down equally for everyone, without corrections', async () => {
        const { join, run, onServer } = setup(lag);
        const [a, b] = [join(), join()];
        await run(1);
        a.input = { ...right, skill: 4 };
        await run(2);
        a.input = idle;
        await run(1.5);
        const uses = (client: Client) =>
            client.events.filter(({ type }) => type === 'skill').length;
        // Once every 0.6 seconds: the cooldown, and the wind-up of the next use.
        expect(uses(a)).toBe(4);
        expect(uses(b)).toBe(4);
        expect(lastDrawn(a, idOf(a))?.x).toBeCloseTo(onServer(a).position.x, 5);
    });

    it('plays the same cards for everyone, however they were drawn', async () => {
        const { join, run, onServer } = setup(lag);
        const [a, b] = [join(), join()];
        await run(1);
        for (let i = 0; i < 12; i++) {
            a.input = { ...idle, skill: 5 };
            await run(1 / TICK_RATE + (i % 3) * 0.3);
            a.input = { ...idle, skill: 'secondary' };
            await run(0.5);
        }
        a.input = idle;
        await run(2);
        const played = ({ events }: Client) =>
            events.flatMap((event) => (event.type === 'explosion' ? [event.radius] : []));
        expect(played(a).length).toBeGreaterThan(4);
        expect(new Set(played(a)).size).toBeGreaterThan(1);
        expect(played(a)).toEqual(played(b));
        expect(a.session.player?.buffs).toEqual(onServer(a).buffs);
    });

    it('rolls at once, and never corrects it', async () => {
        const { join, run, onServer } = setup(lag);
        const a = join();
        await run(1);
        a.drawn.clear();
        for (const move of [
            { x: 1, y: 0 },
            { x: -1, y: 1 },
            { x: 0, y: 0 },
        ]) {
            a.input = { move, aim: ahead, skill: 'dodge' };
            await run(1 / TICK_RATE);
            expect(a.session.player?.action?.skill).toBe('roll');
            a.input = right;
            await run(1.2);
        }
        a.input = idle;
        const predicted = a.drawn.get(idOf(a))?.at(-1);
        await run(1.5);
        expect(a.session.player?.position).toEqual(onServer(a).position);
        // It only moved on by as much as it takes to stop.
        expect(Math.abs((lastDrawn(a, idOf(a))?.x ?? 0) - (predicted?.x ?? 0))).toBeLessThan(0.5);
        for (const step of steps(a.drawn.get(idOf(a))))
            expect(Math.abs(step)).toBeLessThan((SPEED / TICK_RATE) * 1.01);
    });

    it('throws to where we aim at the last moment, for everyone', async () => {
        const { join, run } = setup(lag);
        const [a, b] = [join(), join()];
        await run(1);
        a.input = { ...idle, aim: { x: 5, y: 0 }, skill: 7 };
        await run(1 / TICK_RATE);
        a.input = { ...idle, aim: { x: 0, y: 8 } };
        await run(1.5);
        const spots = ({ events }: Client) =>
            events.flatMap((event) => (event.type === 'explosion' ? [event.position] : []));
        expect(spots(a)).toEqual([{ x: 0, y: 8 }]);
        expect(spots(b)).toEqual(spots(a));
    });

    it('charges for as long as the key is held, and never corrects it', async () => {
        const { join, run, onServer } = setup(lag);
        const a = join();
        await run(1);
        a.input = { ...idle, skill: 5 };
        await run(1.5);
        a.input = idle;
        await run(1);
        a.drawn.clear();
        const gallop = { ...idle, aim: { x: 0, y: 100 }, skill: 6 };
        for (const [seconds, least] of [
            [0.4, 0.35],
            [3, 0.4],
        ] as const) {
            const cards = a.session.player?.buffs.card?.stacks ?? 0;
            expect(cards).toBeGreaterThan(1);
            a.input = gallop;
            let used = 0;
            for (let i = 0; i < seconds * TICK_RATE; i++) {
                await run(1 / TICK_RATE);
                if (a.session.player?.action?.skill === 'gallop') used++;
            }
            expect(used / TICK_RATE).toBeGreaterThan(least);
            a.input = { ...idle, skill: 5 };
            await run(1.5);
        }
        a.input = idle;
        await run(1.5);
        expect(a.session.player?.position).toEqual(onServer(a).position);
        expect(a.session.player?.buffs).toEqual(onServer(a).buffs);
        for (const step of steps(a.drawn.get(idOf(a))))
            expect(Math.abs(step)).toBeLessThan((SPEED / TICK_RATE) * 1.01);
    });

    it('lets us roll through an attack as we see it land', async () => {
        const { game, join, run, onServer, disagreements } = setup(lag);
        const a = join();
        await run(1);
        const biter = spawnActor(game.world, content, 'biter', { x: 1, y: 0 });
        a.react = ({ actors }) => {
            const claw = actors.find(({ id }) => id === biter.id)?.action;
            const isLanding = claw && !claw.executed && claw.elapsed > 0.4 * TICK_RATE;
            return isLanding ? { ...idle, skill: 'dodge' } : idle;
        };
        await run(3);
        const { position, health } = onServer(a);
        expect(position.x).toBeGreaterThan(0.2);
        expect(Math.hypot(position.x - 1, position.y)).toBeLessThan(2);
        expect(health).toBe(30);
        expect(a.events.filter(({ type }) => type === 'hit')).toEqual([]);
        expect(disagreements).toEqual([]);
    });

    it('shows our own hit at once', async () => {
        const { game, join, run } = setup(lag);
        const a = join();
        await run(1);
        spawnActor(game.world, content, 'dummy', { x: 1.5, y: 0 });
        await run(1);
        a.input = { ...idle, skill: 0 };
        await run(0.1);
        expect(a.events.filter(({ type }) => type === 'hit')).toHaveLength(1);
    });

    it('shows every step of a longer skill exactly once', async () => {
        const { game, join, run } = setup(lag);
        const [a, b] = [join(), join()];
        await run(1);
        for (const x of [3, 7, 11]) spawnActor(game.world, content, 'dummy', { x, y: 0 });
        await run(1);
        a.input = { ...idle, skill: 1 };
        await run(1 / TICK_RATE);
        a.input = idle;
        await run(0.15);
        const sizes = (client: Client) =>
            client.events.flatMap((event) => (event.type === 'explosion' ? [event.radius] : []));
        expect(sizes(a)).toEqual([1]);

        await run(2);
        for (const client of [a, b]) {
            expect(sizes(client)).toEqual([1, 2, 3]);
            expect(client.events.filter(({ type }) => type === 'hit')).toHaveLength(3);
        }
    });

    it('shows everyone once what a mark of ours sets off, although we could not foresee it', async () => {
        const { game, join, run, onServer } = setup(lag);
        const [a, b] = [join(), join()];
        await run(1);
        const dummy = spawnActor(game.world, content, 'dummy', { x: 5, y: 0 });
        giveBuff(content, dummy, 'marked', onServer(a).id);
        await run(1.5);
        for (const { events } of [a, b]) {
            const explosions = events.filter(({ type }) => type === 'explosion');
            expect(explosions).toHaveLength(1);
            expect(explosions[0]).toMatchObject({ position: { x: 5, y: 0 } });
            expect(events.filter(({ type }) => type === 'hit')).toHaveLength(1);
        }
    });

    it('lands a thrown skill on the same spot for everyone, even when moving', async () => {
        const { join, run } = setup(lag);
        const [a, b] = [join(), join()];
        await run(1);
        a.input = { move: { x: 0, y: 1 }, aim: { x: 7, y: -4 } };
        await run(0.5);
        a.input = { ...a.input, skill: 3 };
        await run(1 / TICK_RATE);
        a.input = { move: { x: 0, y: 1 }, aim: { x: -20, y: 9 } };
        await run(1.5);
        for (const { events } of [a, b]) {
            const explosions = events.filter(({ type }) => type === 'explosion');
            expect(explosions).toHaveLength(1);
            expect(explosions[0]).toMatchObject({ position: { x: 7, y: -4 } });
        }
    });

    it('shows an explosion exactly when its warning runs out', async () => {
        const { join, run } = setup(lag);
        const [a, b] = [join(), join()];
        await run(2);
        a.input = { ...idle, skill: 2 };
        const firstFrames = [new Map<string, number>(), new Map<string, number>()];
        for (let frame = 0; frame < 120; frame++) {
            await run(1 / TICK_RATE);
            a.input = idle;
            for (const [index, { events }] of [a, b].entries()) {
                for (const { type } of events) {
                    if (!firstFrames[index]?.has(type)) firstFrames[index]?.set(type, frame);
                }
            }
        }
        for (const frames of firstFrames) {
            const gap = (frames.get('explosion') ?? 0) - (frames.get('telegraph') ?? 0);
            expect(Math.abs(gap - TICK_RATE / 2)).toBeLessThanOrEqual(3);
        }
        // The thrower sees the warning as soon as the wind-up ends.
        expect(firstFrames[0]?.get('telegraph')).toBeLessThanOrEqual(6);
        for (const { events } of [a, b]) {
            expect(events.filter(({ type }) => type === 'telegraph')).toHaveLength(1);
            expect(events.filter(({ type }) => type === 'explosion')).toHaveLength(1);
        }
    });

    it('is as responsive as before soon after a hidden tab', async () => {
        const { join, run } = setup(lag);
        const [a] = [join(), join()];
        await run(3);
        const before = a.behind;
        a.asleep = true;
        await run(4);
        a.asleep = false;
        await run(0.5);
        expect(a.behind).toBeLessThan(before + 3);
    });

    it('shows at once that we were put elsewhere, however close', async () => {
        const { game, join, run, onServer } = setup(lag);
        const a = join();
        await run(1);
        const { x, y } = onServer(a).position;
        a.drawn.clear();
        game.change(({ interventions }) => {
            interventions.send(onServer(a), { x: x + 2, y });
        });
        await run(1);
        const moves = steps(a.drawn.get(idOf(a))).filter((step) => Math.abs(step) > 0.001);
        expect(moves).toHaveLength(1);
        expect(moves[0]).toBeCloseTo(2);
    });

    it('blends in a small push from the server, but jumps when far away', async () => {
        const { join, run, onServer } = setup(lag);
        const a = join();
        await run(1);
        a.drawn.clear();
        onServer(a).position.x += 1;
        await run(1.5);
        expect(lastDrawn(a, idOf(a))?.x).toBeCloseTo(onServer(a).position.x, 3);
        expect(Math.max(...steps(a.drawn.get(idOf(a))))).toBeLessThan(0.25);

        a.drawn.clear();
        onServer(a).position.x += 10;
        await run(1);
        expect(Math.max(...steps(a.drawn.get(idOf(a))))).toBeCloseTo(10, 3);
    });

    it('pauses only while every player is in a menu', async () => {
        const { game, join, run } = setup(lag);
        const [a, b] = [join(), join()];
        await run(1);
        const ticksDuring = async (seconds: number) => {
            const before = game.world.tick;
            await run(seconds);
            return game.world.tick - before;
        };

        a.session.setMenu(true);
        await run(0.5);
        expect(await ticksDuring(1)).toBe(TICK_RATE);
        expect(a.session.paused).toBe(false);

        b.session.setMenu(true);
        await run(0.5);
        expect(await ticksDuring(1)).toBe(0);
        expect([a.session.paused, b.session.paused]).toEqual([true, true]);

        a.session.setMenu(false);
        await run(0.5);
        expect(await ticksDuring(1)).toBe(TICK_RATE);
        expect([a.session.paused, b.session.paused]).toEqual([false, false]);

        a.leave();
        await run(0.5);
        expect(await ticksDuring(1)).toBe(0);
    });
});

describe.each([0, 100, 250])('being attacked with %i ms of lag', (lag) => {
    const hitsOn = (client: Client) =>
        client.events.filter((event) => event.type === 'hit' && event.target === idOf(client));
    const clawProgress = (shown: Frame) =>
        shown.actors.find(({ kind }) => kind === 'biter')?.action?.elapsed ?? 0;

    it('lets a player dodge at the last moment on their own screen', async () => {
        const { game, join, run, onServer, disagreements } = setup(lag);
        const a = join();
        await run(1);
        const biter = spawnActor(game.world, content, 'biter', { x: 2, y: 0 });
        // The claw takes 30 ticks. Leaving after 18 is just enough to get clear.
        a.react = (shown) =>
            clawProgress(shown) >= 18 ? { move: { x: -1, y: 0 }, aim: ahead } : a.input;

        let serverDistance = 0;
        while (!biter.action?.executed) {
            await run(1 / TICK_RATE);
            serverDistance = biter.position.x - onServer(a).position.x;
        }
        // Without a verdict, lag would have made this a hit.
        if (lag > 0) expect(serverDistance).toBeLessThan(2.5);

        await run(1);
        expect(onServer(a).health).toBe(30);
        expect(hitsOn(a)).toHaveLength(0);
        expect(disagreements).toEqual([]);
    });

    it('hits a player who stays, and shows it the moment they see it land', async () => {
        const { game, join, run, onServer, disagreements } = setup(lag);
        const [a, b] = [join(), join()];
        b.input = { move: { x: 0, y: 1 }, aim: ahead };
        await run(1);
        spawnActor(game.world, content, 'biter', { x: 2, y: 0 });

        let hitAfter: number | undefined;
        let landedAfter: number | undefined;
        for (let frame = 0; frame < 90; frame++) {
            await run(1 / TICK_RATE);
            if (hitsOn(a).length > 0) hitAfter ??= frame;
            if (a.events.some(({ type }) => type === 'skill')) landedAfter ??= frame;
        }
        expect((hitAfter ?? Infinity) - (landedAfter ?? 0)).toBeLessThanOrEqual(1);
        expect(hitsOn(a)).toHaveLength(1);
        expect(onServer(a).health).toBe(20);
        expect(onServer(b).health).toBe(30);
        expect(b.events.filter(({ type }) => type === 'hit')).toHaveLength(1);
        expect(disagreements).toEqual([]);
    });

    it('shows a hit evaded the moment they see it land, in part or completely, as the server has it', async () => {
        // The claw deals 10, so two charges take 8 of it, and one that is worth it all.
        for (const [evasion, left, shown] of [
            [4, 28, { type: 'hit', amount: 2, evaded: 8 }],
            [12, 30, { type: 'evade', amount: 10 }],
        ] as const) {
            const slippery: Content = {
                ...content,
                actors: { ...content.actors, hero: { ...hero, stats: { evasion } } },
            };
            const { game, join, run, onServer } = setup(lag, slippery);
            const [a, b] = [join(), join()];
            b.input = { move: { x: 0, y: 1 }, aim: ahead };
            await run(1);
            spawnActor(game.world, slippery, 'biter', { x: 2, y: 0 });
            let evadedAfter: number | undefined;
            let landedAfter: number | undefined;
            const about = (client: Client) =>
                client.events.filter(
                    (event) =>
                        (event.type === 'hit' || event.type === 'evade') &&
                        event.target === idOf(a),
                );
            for (let frame = 0; frame < 90; frame++) {
                await run(1 / TICK_RATE);
                if (about(a).length > 0) evadedAfter ??= frame;
                if (a.events.some(({ type }) => type === 'skill')) landedAfter ??= frame;
            }
            expect((evadedAfter ?? Infinity) - (landedAfter ?? 0)).toBeLessThanOrEqual(1);
            expect(onServer(a).health).toBe(left);
            // Once for each of them, and the same.
            for (const client of [a, b]) expect(about(client)).toMatchObject([shown]);
            const own = a.session.world.actors.find(({ id }) => id === idOf(a));
            expect(own?.evasion?.spent).toBe(onServer(a).evasion?.spent);
        }
    });

    it('ends up showing every hit as the server has it, while charges run out and come back', async () => {
        const slippery: Content = {
            ...content,
            actors: {
                ...content.actors,
                hero: { ...hero, maxHealth: 1000, stats: { evasion: 2, evasionRecovery: 4 } },
            },
        };
        const { game, join, run, onServer } = setup(lag, slippery);
        const [a, b] = [join(), join()];
        b.input = { move: { x: 0, y: 1 }, aim: ahead };
        await run(1);
        const nibbler = spawnActor(game.world, slippery, 'nibbler', { x: 1, y: 0 });
        await run(10);
        nibbler.health = 0;
        await run(1);
        const lastShown = (client: Client) => {
            const shown = new Map<number, string>();
            for (const event of client.events)
                if ((event.type === 'hit' || event.type === 'evade') && event.hitId !== undefined)
                    if (event.target === idOf(a)) shown.set(event.hitId, event.type);
            return shown;
        };
        const seen = lastShown(b);
        expect(new Set(seen.values())).toEqual(new Set(['hit', 'evade']));
        expect(lastShown(a)).toEqual(seen);
        expect(onServer(a).health).toBeLessThan(1000);
    });

    it('does not let a silent player off', async () => {
        const { game, join, run, onServer } = setup(lag);
        const [a] = [join(), join()];
        await run(1);
        spawnActor(game.world, content, 'biter', { x: 1, y: 0 });
        a.asleep = true;
        await run(0.6);
        expect(onServer(a).health).toBe(30);
        await run(0.6);
        expect(onServer(a).health).toBe(20);
    });
});

it("takes the player's side in a disagreement, and reports how far apart they were", async () => {
    const { game, run, disagreements } = setup(0);
    const [near, far] = createPair();
    const decode = createSnapshotDecoder();
    let hitId: number | undefined;
    near.onMessage((data) => {
        if (typeof data === 'string') return;
        for (const { event } of decode(data).events)
            if (event.type === 'incoming') ({ hitId } = event);
    });
    game.join(far);
    spawnActor(game.world, content, 'biter', { x: 1, y: 0 });
    while (hitId === undefined) await run(1 / TICK_RATE);

    const verdicts = [{ hitId, position: { x: -5, y: 0 } }];
    near.send(JSON.stringify({ type: 'input', seq: 1, input: { ...idle, verdicts } }));
    await run(1);
    expect(game.world.actors.find(({ kind }) => kind === 'hero')?.health).toBe(30);
    expect(disagreements).toHaveLength(1);
    expect(disagreements[0]?.distance).toBeCloseTo(5);
});

describe('joining and leaving', () => {
    it('removes players who leave, and starts over once everyone has', async () => {
        const { game, join, run } = setup(0);
        const [a, b] = [join(), join()];
        await run(1);
        const leftId = idOf(b);
        b.leave();
        await run(0.5);
        expect(a.session.world.actors.map(({ id }) => id)).toEqual([idOf(a)]);
        expect(idOf(a)).not.toBe(leftId);

        a.leave();
        join();
        expect(game.world.tick).toBe(0);
        expect(game.world.actors).toHaveLength(1);
    });

    it('collects what clients measured', async () => {
        const reports: Record<string, unknown>[] = [];
        const monitor = {
            record: () => {},
            report: (_player: number, stats: Record<string, unknown>) => reports.push(stats),
        };
        const game = createGame(content, 'hero', () => 1, strictHost, monitor);
        const [near, far] = createPair();
        const diagnostics = { meter: createMeter(), describe: () => ({ renderer: 'none' }) };
        const session = createSession(addLag(near, 100), content, diagnostics);
        game.join(far);
        for (let frame = 0; frame < 360; frame++) {
            if (!session.paused) session.tick(idle);
            session.frame(1 / TICK_RATE, 1);
            await game.tick();
            vi.advanceTimersByTime(frame % 3 === 0 ? 16 : 17);
        }
        expect(reports).toHaveLength(1);
        const ping = reports[0]?.pingMs as Summary;
        expect(reports[0]).toMatchObject({ renderer: 'none', delayTicks: { count: 300 } });
        expect(ping.median).toBeGreaterThan(75);
        expect(ping.median).toBeLessThan(125);
        expect(reports[0]).not.toHaveProperty('correction');
    });

    it('turns away a fifth player', async () => {
        const { game, join, run } = setup(0);
        for (let i = 0; i < 5; i++) join();
        await run(0.5);
        expect(game.world.actors).toHaveLength(4);
    });

    it('ignores malformed messages', async () => {
        const { game, run } = setup(0);
        const [near, far] = createPair();
        game.join(far);
        for (const data of [
            '',
            'null',
            '[]',
            '{"type":"input"}',
            '{"type":"input","seq":1,"input":{"move":{"x":"1","y":0},"aim":{"x":0,"y":0}}}',
            '{"type":"input","seq":1,"input":{"move":{"x":1e999,"y":0},"aim":{"x":0,"y":0}}}',
            '{"type":"input","seq":1,"input":{"move":{"x":1,"y":0},"aim":{"x":0,"y":0},"skill":"0"}}',
            '{"type":"menu","open":"yes"}',
            '{"type":"input","seq":1,"input":{"move":{"x":1,"y":0},"aim":{"x":0,"y":0},"verdicts":[{}]}}',
        ]) {
            near.send(data);
        }
        await run(0.2);
        expect(game.world.actors[0]?.position).toEqual(still);
        expect(game.world.tick).toBe(12);
    });
});
