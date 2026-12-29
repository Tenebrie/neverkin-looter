import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import { FEEL_PARTS, getFeelKey } from '../../src/client/hitFeel.ts';
import { tuning } from '../../src/client/tuning.ts';
import { createViewBuilder } from '../../src/client/view/viewBuilder.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content, SkillDef } from '../../src/sim/content.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const FAR = 0.7;
const body = { radius: 0.5, moveSpeed: 5, acceleration: 1000, respawnTime: 1 };
const chop: SkillDef = {
    ...{ windup: 0.1, recovery: 0.3, moveFactor: 1, area: { range: 4, arc: 2 }, attack: 'heavy' },
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, 1);
    },
};
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', maxHealth: 100, skills: ['chop'] },
        rat: { ...body, team: 'monsters', maxHealth: 1000, skills: [] },
    },
    skills: { chop },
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

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    tuning.reset();
});

/** Hits a rat once or twice. Returns how far from its place it is drawn in every frame from the first hit that is seen on. */
async function hit(lag: number, hits: readonly number[]) {
    const game = createGame(content, 'hero', () => 1, strictHost);
    game.world.handling = { knock: { heavy: FAR } };
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), content);
    const builder = createViewBuilder(content);
    game.join(far);
    const drawn: number[] = [];
    let start: number | undefined;
    let isHit = false;
    for (let tick = 0; tick < 260; tick++) {
        const hero = game.world.actors.find(({ kind }) => kind === 'hero');
        if (tick === 100 && hero) {
            start = hero.position.x + 2;
            spawnActor(game.world, content, 'rat', { x: start, y: hero.position.y });
        }
        const input: ActorInput = {
            ...{ move: { x: 0, y: 0 }, aim: { x: 1000, y: 0 } },
            ...(hits.includes(tick) && { skill: 0 as const }),
        };
        if (!session.paused) session.tick(input);
        const { actors, events, time, arrived } = session.frame(session.paused ? 0 : 1 / 60, 1);
        isHit ||= events.some(({ type }) => type === 'hit');
        builder.record(events, time, session.playerId, arrived);
        const view = builder.view(actors, { x: 0, y: 0 }, time);
        const rat = view.actors.find(({ kind }) => kind === 'rat');
        if (rat && isHit) drawn.push(rat.position.x - (start ?? 0));
        await game.tick();
        vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
    }
    return drawn;
}

const lags = [0, 100, 200];
it.each(lags)('is one smooth push for whoever hits, at once, with %i ms of lag', async (lag) => {
    // Without the hold that is on trial, which would come first.
    tuning.set('hits.weight', 0);
    const drawn = await hit(lag, [160]);
    expect(drawn.length).toBeGreaterThan(60);
    // As soon as the hit is seen, and through in the time that it takes.
    expect(drawn[3]).toBeGreaterThan(FAR * 0.25);
    expect(drawn[14]).toBeCloseTo(FAR, 1);
    expect(drawn.at(-1)).toBeCloseTo(FAR, 1);
    // It neither comes back nor goes further in between.
    const steps = drawn.slice(1).map((now, index) => now - (drawn[index] ?? 0));
    expect(Math.min(...steps)).toBeGreaterThan(-0.04);
    expect(Math.max(...steps)).toBeLessThan(FAR * 0.3);
    expect(Math.max(...drawn)).toBeLessThan(FAR * 1.1);
});

it.each(lags)('adds up with the next one, with %i ms of lag', async (lag) => {
    const drawn = await hit(lag, [150, 175]);
    expect(drawn.at(-1)).toBeCloseTo(2 * FAR, 1);
    expect(Math.max(...drawn)).toBeLessThan(2 * FAR * 1.1);
});

it.each(lags)('is held first, and then the same push, with %i ms of lag', async (lag) => {
    const drawn = await hit(lag, [160]);
    // The hold of a heavy hit, in ticks.
    for (const away of drawn.slice(0, 6)) expect(Math.abs(away)).toBeLessThan(0.01);
    expect(drawn[9]).toBeGreaterThan(FAR * 0.3);
    expect(drawn[20]).toBeCloseTo(FAR, 1);
    expect(drawn.at(-1)).toBeCloseTo(FAR, 2);
    const steps = drawn.slice(1).map((now, index) => now - (drawn[index] ?? 0));
    expect(Math.min(...steps)).toBeGreaterThan(-0.04);
    expect(Math.max(...steps)).toBeLessThan(FAR * 0.4);
    expect(Math.max(...drawn)).toBeLessThan(FAR * 1.1);
});

it.each(lags)(
    'is as today with the switch off, or all sliders at that end, with %i ms of lag',
    async (lag) => {
        const hits = [150, 160, 175];
        const heavier = await hit(lag, hits);
        for (const name of [
            ...(['holds', 'kills', 'crowd', 'trembles', 'folds', 'together', 'eases'] as const),
        ])
            tuning.set(getFeelKey('heavy', name), FEEL_PARTS[name].before);
        const atThatEnd = await hit(lag, hits);
        tuning.reset();
        tuning.set('hits.weight', 0);
        const today = await hit(lag, hits);
        expect(atThatEnd).toEqual(today);
        expect(heavier).not.toEqual(today);
    },
);
