import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content, SkillDef } from '../../src/sim/content.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const slam: SkillDef = {
    ...{ windup: 0.1, recovery: 0.3, moveFactor: 0, area: { range: 5, arc: Math.PI * 2 } },
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, 1);
    },
};
const body = { radius: 0.5, moveSpeed: 5, acceleration: 60 };
/** The player and a brawler who slam at each other, with a wall between them that is tall or low. */
const createContent = (isTall: boolean): Content => ({
    room: { width: 60, height: 60, props: [{ kind: 'wall', position: { x: 1.5, y: 0 } }] },
    props: { wall: { solid: { width: 0.5, depth: 8 }, isTall } },
    actors: {
        hero: { ...body, team: 'players', maxHealth: 1e6, skills: ['slam'], respawnTime: 1 },
        brawler: {
            ...{ ...body, team: 'monsters', maxHealth: 1e6, skills: ['slam'] },
            think: () => ({ move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, skill: 0 }),
        },
    },
    skills: { slam },
});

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
});

/** Who a client shows being hit, and who lost health on the server. */
async function fight(isTall: boolean) {
    const content = createContent(isTall);
    const game = createGame(content, 'hero', () => 1, strictHost);
    const [near, far] = createPair();
    const session = createSession(addLag(near, 100), content);
    game.join(far);
    const brawler = spawnActor(game.world, content, 'brawler', { x: 3, y: 0 });
    const shown: SimEvent[] = [];
    for (let tick = 0; tick < 120; tick++) {
        const input: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 3, y: 0 }, skill: 0 };
        const hero = game.world.actors.find(({ id }) => id === session.playerId);
        if (hero && tick < 10) hero.position = { x: 0, y: 0 };
        if (!session.paused) session.tick(input);
        shown.push(...session.frame(session.paused ? 0 : 1 / 60, 1).events);
        await game.tick();
        vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
    }
    const hero = game.world.actors.find(({ id }) => id === session.playerId);
    const isShown = (id: number | undefined) =>
        shown.some((event) => event.type === 'hit' && event.target === id);
    return {
        shown: [isShown(brawler.id), isShown(session.playerId)],
        hurt: [brawler.health < 1e6, hero !== undefined && hero.health < 1e6],
    };
}

it('shows nobody being hit through a wall, neither by us nor us by others', async () => {
    expect(await fight(false)).toEqual({ shown: [true, true], hurt: [true, true] });
    expect(await fight(true)).toEqual({ shown: [false, false], hurt: [false, false] });
});
