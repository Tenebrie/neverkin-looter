import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import { createPace } from '../../src/server/tickPace.ts';
import type { Content } from '../../src/sim/content.ts';
import { createFixedStep } from '../../src/sim/fixedStep.ts';
import { createRng, getNextFloat } from '../../src/sim/rng.ts';
import type { Vec2 } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

// Nothing here waits for real time: every millisecond is simulated.

/** What goes wrong, by the time in milliseconds. */
interface Conditions {
    /** Milliseconds a message takes, one way. */
    delay?: (now: number) => number;
    /** Nothing gets through. Messages arrive once it is over. */
    stuck?: (now: number) => boolean;
    /** Milliseconds between two frames of the client. */
    frameMs?: (now: number) => number;
    /** Milliseconds the server needs for a tick. */
    tickMs?: (now: number) => number;
    /** How fast the client's time passes. Only a modified client is far from 1. */
    speed?: number;
}

const FIGHT_START = 2000;
const FIGHT_END = 14_000;
const END = 18_000;
const CASTS_PER_SECOND = 20;
/** After an outage, what has piled up takes a moment to get through. */
const MESSAGES_PER_MS = 20;

const still: Vec2 = { x: 0, y: 0 };
const body = { radius: 0.5, acceleration: 60, maxHealth: 1e6 };

/** Notes how much damage every cast did to the monster, which keeps darting in and out of range. */
const createContent = (casts: number[]): Content => ({
    room: { width: 60, height: 60 },
    actors: {
        hero: {
            ...body,
            team: 'players',
            moveSpeed: 6,
            skills: ['jab'],
            stats: { criticalChance: 0.3, criticalDamage: 0.5 },
        },
        runner: {
            ...body,
            team: 'monsters',
            moveSpeed: 5,
            skills: [],
            think: ({ tick }) => ({ aim: still, move: { x: tick % 90 < 45 ? 1 : -1, y: 0 } }),
        },
    },
    skills: {
        jab: {
            windup: 1 / 60,
            recovery: 2 / 60,
            moveFactor: 1,
            area: { range: 2, arc: Math.PI * 2 },
            execute(ctx) {
                const targets = ctx.targets();
                const cast = casts.push(0) - 1;
                for (const target of targets) {
                    void ctx.damage(target, 1).then(({ amount }) => (casts[cast] = amount));
                }
            },
        },
    },
});

async function fight({
    delay = () => 0,
    stuck = () => false,
    frameMs = () => 1000 / 60,
    tickMs = () => 0.5,
    speed = 1,
}: Conditions) {
    let now = 0;
    const onServer: number[] = [];
    const onScreen: number[] = [];

    const handlers: ((data: Message) => void)[] = [];
    const wires: { to: number; waiting: { at: number; data: Message }[] }[] = [];
    const createEnd = (own: number): Connection => {
        const wire: (typeof wires)[number] = { to: 1 - own, waiting: [] };
        wires.push(wire);
        let last = 0;
        return {
            send(data) {
                // Messages never overtake each other.
                last = Math.max(last, now + delay(now));
                wire.waiting.push({ at: last, data });
            },
            onMessage: (handler) => (handlers[own] = handler),
            onClose() {},
            close() {},
        };
    };
    const deliver = () => {
        if (stuck(now)) return;
        for (const { to, waiting } of wires) {
            for (let i = 0; i < MESSAGES_PER_MS && waiting[0] && waiting[0].at <= now; i++) {
                const message = waiting.shift();
                if (message) handlers[to]?.(message.data);
            }
        }
    };

    const serverContent = createContent(onServer);
    /** Inputs waiting on the server, as of its last tick. */
    let backlog = 0;
    const game = createGame(serverContent, 'hero', () => 1, strictHost, {
        record(name, value) {
            if (name.startsWith('backlog')) backlog = value;
        },
        report() {},
    });
    const session = createSession(createEnd(0), createContent(onScreen));
    game.join(createEnd(1));
    spawnActor(game.world, serverContent, 'runner', { x: 1, y: 0 });

    const pace = createPace();
    let serverFreeAt = 0;
    const act = createFixedStep(() => {
        const fighting = now >= FIGHT_START && now < FIGHT_END;
        session.tick({ move: still, aim: { x: 9, y: 0 }, ...(fighting && { skill: 0 }) });
    });
    let hasWaited = false;
    let lastFrame = 0;
    let nextFrame = 0;
    for (; now < END; now++) {
        deliver();
        const skipped = pace.pass(1 / 1000);
        if (skipped > 0) game.skip(skipped);
        while (serverFreeAt <= now && pace.take()) {
            await game.tick(pace.due);
            serverFreeAt = Math.max(serverFreeAt, now) + tickMs(now);
        }
        if (now < nextFrame) continue;
        const gap = ((now - lastFrame) / 1000) * speed;
        lastFrame = now;
        nextFrame += frameMs(now);
        // The same as in main.ts.
        const elapsed = session.paused || gap > 0.25 ? 0 : gap;
        const amount = act(elapsed);
        hasWaited ||= session.isWaiting;
        if (session.player) session.frame(elapsed, amount);
    }

    const seen = onScreen.filter(Boolean).length;
    const wrong = onScreen.filter((amount, cast) => amount !== onServer[cast]).length;
    const criticals = onScreen.filter((amount) => amount > 1).length;
    return {
        backlog,
        hasWaited,
        isWaiting: session.isWaiting,
        onScreen: onScreen.length,
        onServer: onServer.length,
        seen,
        criticals,
        wrong: wrong / seen,
    };
}

const during = (start: number, end: number) => (now: number) => now >= start && now < end;
const uneven = () => {
    const rng = createRng(1);
    return () => 50 + getNextFloat(rng) * 150;
};
/** A frame or tick around this time takes a second. */
const freeze = (usual: number) => (now: number) => (during(6000, 6018)(now) ? 1000 : usual);
const overload = (now: number) => (during(8000, 12_000)(now) ? 25 : 0.5);

describe('in bad conditions, every cast counts and hits what it hit on screen', () => {
    it.each<[string, Conditions]>([
        ['nothing wrong', {}],
        ['a ping of 100 ms', { delay: () => 50 }],
        ['a ping of 300 ms', { delay: () => 150 }],
        ['an uneven ping', { delay: uneven() }],
        ['a connection that gets stuck', { delay: () => 25, stuck: during(6000, 8000) }],
        ['a slow client', { delay: () => 25, frameMs: () => 83 }],
        ['a client that freezes', { delay: () => 25, frameMs: freeze(1000 / 60) }],
        ['an overloaded server', { delay: () => 25, tickMs: overload }],
        ['a server that freezes', { delay: () => 25, tickMs: freeze(0.5) }],
        [
            'all at once',
            {
                delay: uneven(),
                stuck: during(4000, 6000),
                frameMs: () => 83,
                tickMs: overload,
            },
        ],
    ])('%s', async (_name, conditions) => {
        const { onScreen, onServer, seen, criticals, wrong } = await fight(conditions);
        expect(onScreen).toBeGreaterThan(200);
        expect(onServer).toBe(onScreen);
        expect(seen).toBeGreaterThan(50);
        expect(criticals).toBeGreaterThan(5);
        expect(wrong).toBeLessThan(0.05);
    });
});

it.each<[string, Conditions]>([
    ['the connection is gone', { delay: () => 25, stuck: during(3000, 13_000) }],
    [
        'the server sleeps',
        {
            delay: () => 25,
            stuck: during(3000, 13_000),
            tickMs: (now) => (during(3000, 3018)(now) ? 8000 : 0.5),
        },
    ],
])('goes on without a delay after %s for a long time', async (_name, conditions) => {
    const { backlog, hasWaited, isWaiting, onScreen, onServer } = await fight(conditions);
    expect(backlog).toBeLessThan(5);
    expect({ hasWaited, isWaiting }).toEqual({ hasWaited: true, isWaiting: false });
    // She stood still for most of it, and nothing from before or after that is lost.
    expect(onScreen).toBeLessThan(100);
    expect(onScreen).toBeGreaterThan(50);
    expect(onServer).toBe(onScreen);
});

it('a client that runs too fast gets no more time than has passed', async () => {
    const { backlog, onScreen, onServer } = await fight({ delay: () => 25, speed: 2 });
    expect(backlog).toBeLessThan(10);
    expect(onScreen).toBeGreaterThan(400);
    expect(onServer).toBeLessThanOrEqual(((END - FIGHT_START / 2) / 1000) * CASTS_PER_SECOND);
});
