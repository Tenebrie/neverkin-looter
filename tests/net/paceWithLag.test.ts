import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../src/client/session.ts';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createSnapshotDecoder } from '../../src/net/snapshot.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import { giveBuff, takeBuff } from '../../src/sim/buffs.ts';
import type { Disagreement } from '../../src/sim/combat.ts';
import type { Content } from '../../src/sim/content.ts';
import type { Actor, ActorInput, Vec2 } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const body = { radius: 0.4, acceleration: 60 };
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: {
            ...{ ...body, team: 'players', moveSpeed: 7, maxHealth: 1e6 },
            skills: ['twirl', 'spurt', 'calm'],
        },
        spender: {
            ...{ ...body, team: 'players', moveSpeed: 7, maxHealth: 1e6, respawnTime: 0.5 },
            skills: ['spend', 'rush', 'combo', 'swap'],
        },
        rat: {
            ...{ ...body, team: 'monsters', moveSpeed: 4, maxHealth: 1e6, spreads: true },
            skills: ['bite', 'chill'],
            // Always presses in, and strikes whenever it can.
            think(world, _, actor) {
                const hero = world.actors.find(({ kind }) => kind === 'hero');
                if (!hero) return undefined;
                const [x, y] = [
                    hero.position.x - actor.position.x,
                    hero.position.y - actor.position.y,
                ];
                const far = Math.max(0.01, Math.hypot(x, y));
                const skill = actor.id % 2 === 0 ? ('bite' as const) : ('chill' as const);
                return {
                    move: { x: x / far, y: y / far },
                    aim: { ...hero.position },
                    ...(far < 1.6 && { skill: skill === 'bite' ? 0 : 1 }),
                };
            },
        },
    },
    skills: {
        // Round and round, and each turn that hits makes her faster, which only the server knows of at first.
        twirl: {
            ...{ windup: 0.12, recovery: 0.2, moveFactor: 0.6, area: { range: 3, arc: 6.28 } },
            ...{ attack: 'light', hitsAllAround: true, steps: 'in' },
            async execute(ctx) {
                const hits = await Promise.all(ctx.targets().map((one) => ctx.damage(one, 1)));
                if (hits.some(({ landed }) => landed)) ctx.give(ctx.user, 'hurried');
            },
        },
        // The same without hitting anyone, which her client foresees, as it goes by the skill alone.
        spurt: {
            ...{ windup: 0.1, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 } },
            cooldown: 0.4,
            changeSelf: (self) => self.give('hurried', 2),
            execute() {},
        },
        // Takes some of it away again, a moment later.
        calm: {
            ...{ windup: 0.1, recovery: 0.3, moveFactor: 1, area: { range: 1, arc: 1 } },
            async execute(ctx) {
                await ctx.wait(0.05);
                ctx.takeFrom(ctx.user, 'hurried');
            },
        },
        // Costs what only the server gives.
        spend: {
            ...{ windup: 0.3, recovery: 0.2, moveFactor: 0.4, area: { range: 1, arc: 1 } },
            canUse: (self) => self.stacksOf('sap') >= 10,
            changeSelf: (self) => self.take('sap', 10),
            execute() {},
        },
        // Goes on for as long as there is enough of it.
        rush: {
            ...{ windup: 0.1, recovery: 0.2, moveFactor: 0.4, area: { range: 1, arc: 1 } },
            canUse: (self) => self.stacksOf('sap') >= 10,
            changeSelf: (self) => self.take('sap', 10),
            channel: {
                every: 0.1,
                pay(self) {
                    if (self.stacksOf('sap') < 2) return false;
                    self.take('sap', 2);
                    return true;
                },
            },
            carries: { by: 'dash', speed: () => 16, steering: 'none' },
            execute() {},
        },
        // Goes on with something else once the server has given enough.
        combo: {
            ...{ windup: 0.3, recovery: 0.2, moveFactor: 0.4, area: { range: 1, arc: 1 } },
            followUp: { skill: 'finish', buff: 'ripe', stacks: 1 },
            execute() {},
        },
        finish: {
            ...{ windup: 0.3, recovery: 0.2, moveFactor: 1, area: { range: 1, arc: 1 } },
            changeSelf: (self) => self.take('ripe'),
            execute() {},
        },
        // Does one of two things to them, by what the server has given.
        swap: {
            ...{ windup: 0.1, recovery: 0.2, moveFactor: 1, area: { range: 1, arc: 1 } },
            changeSelf(self) {
                if (self.stacksOf('ripe') === 0) return;
                self.take('ripe');
                self.give('hurried', 3);
            },
            execute() {},
        },
        bite: {
            ...{ windup: 0.3, recovery: 0.2, moveFactor: 1, area: { range: 2.4, arc: 6.28 } },
            execute(ctx) {
                for (const target of ctx.targets()) void ctx.damage(target, 1);
            },
        },
        chill: {
            ...{ windup: 0.4, recovery: 0.4, moveFactor: 1, area: { range: 2.4, arc: 6.28 } },
            async execute(ctx) {
                for (const target of ctx.targets())
                    if ((await ctx.damage(target, 1)).landed) ctx.give(target, 'slowed');
            },
        },
    },
    buffs: {
        hurried: { seconds: 1.5, maxStacks: 6, moveFactor: 1.08, skillSpeed: 1.08 },
        slowed: { seconds: 0.5, moveFactor: 0.7, skillSpeed: 0.9 },
        bound: { seconds: 1, holds: true, moveFactor: 0 },
        // Walks on, but takes no step into a blow.
        pinned: { seconds: 0.6, holds: true, moveFactor: 0.4 },
        // Its cooldowns come back sooner.
        eager: { seconds: 0.7, stats: { tempo: 200 } },
        // Each stack ends alone, or they drain away one by one.
        jittery: {
            seconds: 0.4,
            maxStacks: 5,
            stacksEndAlone: true,
            skillSpeed: 1.1,
            moveFactor: 1.1,
        },
        chilled: { seconds: 0.5, maxStacks: 50, drains: 60, moveFactor: 0.98, skillSpeed: 0.99 },
        // Only what skills cost and go by.
        sap: { maxStacks: 100 },
        ripe: { seconds: 0.5 },
        doomed: { wear: 1e9 },
    },
};

function createPair(): [Connection, Connection] {
    const handlers: ((data: Message) => void)[] = [() => {}, () => {}];
    const end = (own: number): Connection => ({
        send: (data) => handlers[1 - own]?.(data),
        close() {},
        onMessage: (handler) => (handlers[own] = handler),
        onClose() {},
    });
    return [end(0), end(1)];
}

/** How the messages of both ends get to the other one. */
type Line =
    /** Always as fast. */
    | 'even'
    /** Each takes another time. */
    | 'uneven'
    /** For a moment nothing gets through either way, again and again, and then all of it at once. */
    | 'stalling'
    /** The client runs too fast for a while, so that the server drops inputs. */
    | 'losing inputs';

/** Lets nothing through while it is held up, and then everything in its order. */
function createGate(connection: Connection) {
    let isHeldUp = false;
    let waiting: (() => void)[] = [];
    const pass = (deliver: () => void) => {
        if (isHeldUp) waiting.push(deliver);
        else deliver();
    };
    const gated: Connection = {
        ...connection,
        send: (data) => pass(() => connection.send(data)),
        onMessage: (handler) => connection.onMessage((data) => pass(() => handler(data))),
    };
    return {
        gated,
        holdUp: (whether: boolean) => {
            isHeldUp = whether;
            if (whether) return;
            const due = waiting;
            waiting = [];
            for (const deliver of due) deliver();
        },
    };
}

/** What the server does to her every second, by the tick of it, on top of what the rats do. */
const CHANGES = {
    nothing: {},
    'is slowed': { 5: (one) => giveBuff(content, one, 'slowed', 0) },
    'is hastened': { 5: (one) => giveBuff(content, one, 'hurried', 0, { stacks: 3 }) },
    'loses it early': {
        5: (one) => giveBuff(content, one, 'hurried', 0, { stacks: 4 }),
        // Before she has heard of it, with lag, and once more long after that.
        8: (one) => takeBuff(one, 'hurried'),
        20: (one) => giveBuff(content, one, 'slowed', 0),
        45: (one) => takeBuff(one, 'slowed'),
    },
    'has several within a trip': {
        5: (one) => giveBuff(content, one, 'hurried', 0),
        6: (one) => giveBuff(content, one, 'slowed', 0),
        7: (one) => giveBuff(content, one, 'hurried', 0, { stacks: 2 }),
        9: (one) => takeBuff(one, 'hurried', 1),
        11: (one) => {
            takeBuff(one, 'slowed');
            giveBuff(content, one, 'slowed', 0);
        },
    },
    'has stacks that end alone': {
        5: (one) => giveBuff(content, one, 'jittery', 0, { stacks: 2 }),
        12: (one) => giveBuff(content, one, 'jittery', 0),
        19: (one) => giveBuff(content, one, 'jittery', 0, { stacks: 2 }),
    },
    'has it drain away': {
        5: (one) => giveBuff(content, one, 'chilled', 0, { stacks: 30 }),
        25: (one) => giveBuff(content, one, 'chilled', 0, { stacks: 8 }),
    },
    'is pinned': { 5: (one) => giveBuff(content, one, 'pinned', 0) },
    'is ready sooner': { 5: (one) => giveBuff(content, one, 'eager', 0) },
    'is bound': { 5: (one) => giveBuff(content, one, 'bound', 0) },
} satisfies Record<string, Readonly<Record<number, (one: Actor) => void>>>;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
    // Even lag, so that only prediction can differ.
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

/** Always the same numbers, from 0 to 1. */
function createRandom() {
    let last = 7;
    return () => (last = (last * 16807) % 2147483647) / 2147483647;
}

/** Lets someone join, and compares where their client and the server had them after the same input. */
function joinCompared(game: Game, far: Connection, session: Session) {
    /** Where their client had them after each input, and the latest snapshot that it had heard by then. */
    const spots = new Map<number, Vec2 & { heard: number }>();
    const found = {
        struck: 0,
        /** How far apart that was, in metres, by the tick of the server and what their client had heard. */
        apart: [] as { tick: number; heard: number; by: number }[],
        /** How long each snapshot was. */
        bytes: [] as number[],
    };
    let seq = 0;
    const decode = createSnapshotDecoder();
    game.join({
        ...far,
        send(data) {
            if (typeof data !== 'string') {
                const { actors, ack, events } = decode(data);
                const own = actors.find(({ id }) => id === session.playerId);
                const spot = spots.get(ack);
                if (own && spot) {
                    const { x, y } = own.position;
                    const by = Math.hypot(x - spot.x, y - spot.y);
                    found.apart.push({ tick: game.world.tick, heard: spot.heard, by });
                }
                found.bytes.push(data.length);
                found.struck += events.filter(
                    ({ event }) => event.type === 'hit' && event.target === session.playerId,
                ).length;
            }
            far.send(data);
        },
    });
    return {
        found,
        /** Has their client act for a tick, if it can. */
        act: (input: ActorInput) => {
            session.tick(input);
            if (session.player)
                spots.set(++seq, { ...session.player.position, heard: session.world.tick });
        },
    };
}

const getFurthest = (apart: readonly { by: number }[]): number =>
    Math.max(0, ...apart.map(({ by }) => by));

type Doing = 'twirls' | 'walks' | 'twirls and walks' | 'does everything';

/**
 * She stands in the middle of eight rats that are bound, let go again and press in on her, all while they strike at her. Returns
 * how far apart client and server had her at most after the same input, in metres.
 */
async function standInPack(
    lag: number,
    doing: Doing,
    { line = 'even', change = 'nothing' }: { line?: Line; change?: keyof typeof CHANGES } = {},
) {
    if (line === 'uneven') vi.spyOn(Math, 'random').mockImplementation(createRandom());
    const disagreements: Disagreement[] = [];
    const onDisagreement = (one: Disagreement) => disagreements.push(one);
    const game = createGame(content, 'hero', () => 1, { ...strictHost, onDisagreement });
    const [near, far] = createPair();
    const { gated, holdUp } = createGate(addLag(near, lag));
    const session = createSession(gated, content);
    const changes: Readonly<Record<number, (one: Actor) => void>> = CHANGES[change];
    const { found, act } = joinCompared(game, far, session);
    for (let tick = 0; tick < 480; tick++) {
        const hero = game.world.actors.find(({ kind }) => kind === 'hero');
        if (tick === 60 && hero)
            for (let index = 0; index < 8; index++) {
                const angle = (index / 8) * Math.PI * 2;
                const { x, y } = hero.position;
                const spot = { x: x + Math.cos(angle) * 1.5, y: y + Math.sin(angle) * 1.5 };
                spawnActor(game.world, content, 'rat', spot);
            }
        if ((tick === 90 || tick === 270) && hero)
            for (const one of game.world.actors)
                if (one.kind === 'rat') giveBuff(content, one, 'bound', hero.id);
        const walks = doing !== 'twirls' && tick > 90;
        const way = (tick / 70) * Math.PI;
        const others = doing === 'does everything' && tick % 90 > 60;
        const input: ActorInput = {
            move: walks ? { x: Math.cos(way), y: Math.sin(way) } : { x: 0, y: 0 },
            aim: { x: 1000, y: 0 },
            ...(doing !== 'walks' && tick > 90 && { skill: others ? 1 + (tick % 2) : 0 }),
        };
        if (tick > 90 && hero) changes[tick % 60]?.(hero);
        if (line === 'stalling') holdUp(tick % 50 >= 42);
        const isFast = line === 'losing inputs' && tick > 150 && tick < 210;
        for (let times = isFast ? 2 : 1; times > 0; times--) {
            if (session.paused) break;
            act(input);
        }
        session.frame(session.paused ? 0 : 1 / 60, 1);
        await game.tick();
        vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
    }
    return {
        apart: getFurthest(found.apart),
        apartAtLast: getFurthest(found.apart.filter(({ tick }) => tick > 420)),
        compared: found.apart.length,
        struck: found.struck,
        disagreements,
    };
}

const DOINGS: readonly Doing[] = ['twirls', 'walks', 'twirls and walks', 'does everything'];
it.each([0, 100, 200].flatMap((lag) => DOINGS.map((doing) => ({ lag, doing }))))(
    'client and server have someone at the same place who $doing in a pack, with $lag ms of lag',
    async ({ lag, doing }) => {
        const { apart, compared, struck, disagreements } = await standInPack(lag, doing);
        expect(compared).toBeGreaterThan(200);
        expect(struck).toBeGreaterThan(10);
        expect(disagreements).toEqual([]);
        expect(apart).toBeLessThan(0.001);
    },
);

const NAMES = Object.keys(CHANGES) as (keyof typeof CHANGES)[];
const LINES = ['even', 'uneven', 'stalling'] as const;
it.each(
    [0, 100, 200].flatMap((lag) =>
        // Without lag there is nothing to be uneven.
        LINES.filter((line) => lag > 0 || line !== 'uneven').flatMap((line) =>
            NAMES.map((change) => ({ lag, line, change })),
        ),
    ),
)(
    'and someone who $change meanwhile, with $lag ms of lag on a line that is $line',
    async ({ lag, line, change }) => {
        const all = await standInPack(lag, 'does everything', { line, change });
        expect(all.compared).toBeGreaterThan(200);
        expect(all.struck).toBeGreaterThan(10);
        expect(all.disagreements).toEqual([]);
        expect(all.apart).toBeLessThan(0.001);
    },
);

it.each([0, 200].flatMap((lag) => NAMES.map((change) => ({ lag, change }))))(
    'and someone who $change is there again after losing inputs, with $lag ms of lag',
    async ({ lag, change }) => {
        const line = 'losing inputs';
        const all = await standInPack(lag, 'does everything', { line, change });
        // They are gone for good, so nobody could have been at the same place right then.
        expect(all.apart).toBeGreaterThan(0.1);
        expect(all.apartAtLast).toBeLessThan(0.001);
    },
);

/** Lets someone walk on for so many ticks, and compares where they are. `happens` is what the server does before each. */
async function walkOn(
    lag: number,
    ticks: number,
    happens: (one: Actor, tick: number, session: Session) => void,
    skill?: number,
) {
    const game = createGame(content, 'spender', () => 1, { ...strictHost, onDisagreement() {} });
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), content);
    const { found, act } = joinCompared(game, far, session);
    const used = new Set<string>();
    for (let tick = 0; tick < ticks; tick++) {
        const one = game.world.actors[0];
        if (one) happens(one, tick, session);
        if (!session.paused)
            act({
                ...{ move: { x: 1, y: 0 }, aim: { x: 1000, y: 0 } },
                ...(skill !== undefined && tick > 30 && { skill }),
            });
        session.frame(session.paused ? 0 : 1 / 60, 1);
        await game.tick();
        if (one?.action?.executed) used.add(one.action.skill);
        vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
    }
    return { apart: found.apart, used: [...used] };
}

const LAGS = [0, 50, 100, 200];
/** What someone holds, by its slot, what the server gives them meanwhile, and which skills come of it. */
const WAITS = {
    'a skill until the server gave what it costs': {
        skill: 0,
        gives: { sap: 1, every: 5 },
        uses: ['spend'],
    },
    'a skill that goes on for as long as the server gives enough': {
        skill: 1,
        gives: { sap: 2, every: 7 },
        uses: ['rush'],
    },
    'a skill that becomes another once the server gave a buff': {
        skill: 2,
        gives: { ripe: 1, every: 47 },
        uses: ['combo', 'finish'],
    },
    'a skill that does something else once the server gave a buff': {
        skill: 3,
        gives: { ripe: 1, every: 47 },
        uses: ['swap'],
    },
} satisfies Record<string, { skill: number; gives: Record<string, number>; uses: string[] }>;
const HELD = Object.keys(WAITS) as (keyof typeof WAITS)[];
it.each(LAGS.flatMap((lag) => HELD.map((held) => ({ lag, held }))))(
    'and someone who holds $held, with $lag ms of lag',
    async ({ lag, held }) => {
        const { skill, gives, uses } = WAITS[held];
        const { every, ...buffs } = gives;
        const { apart, used } = await walkOn(
            lag,
            400,
            (one, tick) => {
                if (tick <= 30 || tick % every !== 0) return;
                for (const [buff, stacks] of Object.entries(buffs))
                    giveBuff(content, one, buff, one.id, { stacks });
            },
            skill,
        );
        expect(used.sort()).toEqual(uses);
        expect(apart.length).toBeGreaterThan(150);
        expect(getFurthest(apart)).toBeLessThan(0.001);
    },
);

describe('someone who is slowed right after', () => {
    const LAG = 100;
    /**
     * Slows them in each of the first ticks after `begins` says that it has happened, and lists those that put them apart, once
     * their client has heard of what happened.
     */
    async function listApart(begins: (one: Actor, tick: number, session: Session) => boolean) {
        const found: Record<number, number> = {};
        for (let after = 0; after < 20; after++) {
            let began: number | undefined;
            const { apart } = await walkOn(LAG, 160, (one, tick, session) => {
                if (began === undefined && begins(one, tick, session)) began = tick;
                if (began !== undefined && tick === began + after)
                    giveBuff(content, one, 'slowed', 0);
            });
            // The world counts its ticks from the first of these.
            const known = apart.filter(({ heard }) => heard >= (began ?? Infinity));
            expect(known.length).toBeGreaterThan(20);
            const furthest = getFurthest(known);
            if (furthest > 0.001) found[after] = furthest;
        }
        return found;
    }

    it('joining is at the same place', async () => {
        expect(await listApart(() => true)).toEqual({});
    });

    it('coming back to life is too', async () => {
        let died = false;
        const found = await listApart((one, tick) => {
            if (tick === 0) died = false;
            if (tick === 40) giveBuff(content, one, 'doomed', 0);
            died ||= one.health <= 0;
            return died && one.health > 0;
        });
        expect(found).toEqual({});
    });

    it('becoming another class is too', async () => {
        const found = await listApart((one, tick, session) => {
            if (tick === 40) session.chooseClass('hero');
            return one.kind === 'hero';
        });
        expect(found).toEqual({});
    });
});

it('tells someone in a menu, whose friend plays on, no more and more of what has changed', async () => {
    const game = createGame(content, 'hero', () => 1, strictHost);
    const [near, far] = createPair();
    const session = createSession(near, content);
    const { found, act } = joinCompared(game, far, session);
    const [friendNear, friendFar] = createPair();
    const friend = createSession(friendNear, content);
    game.join(friendFar);
    const input = { move: { x: 0, y: 0 }, aim: { x: 9, y: 0 } };
    const kept: number[] = [];
    for (let tick = 0; tick < 1230; tick++) {
        if (tick < 30) act(input);
        if (tick === 30) session.setMenu(true);
        friend.tick(input);
        const one = game.world.actors.find(({ id }) => id === session.playerId);
        // Five blows a second.
        if (one && tick > 30 && tick % 12 === 0) giveBuff(content, one, 'chilled', 0);
        await game.tick();
        kept.push(one?.news?.length ?? 0);
    }
    // Those of half a second.
    expect(Math.max(...kept)).toBe(3);
    expect(found.bytes.at(-1)).toBeLessThan((found.bytes[30] ?? 0) + 60);
});
