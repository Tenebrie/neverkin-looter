import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import { createViewBuilder } from '../../src/client/view/viewBuilder.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content, SkillDef } from '../../src/sim/content.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const body = { radius: 0.5, moveSpeed: 5, acceleration: 1000, respawnTime: 1 };
const WINDUP = 60;
/** Hits whoever stands ahead for this much. */
const createBlow = (windup: number, range: number, damage: number): SkillDef => ({
    ...{ windup, recovery: 0.3, moveFactor: 1, area: { range, arc: 2 }, isWarned: windup > 0 },
    ...(windup === 0 && { attack: 'heavy' }),
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, damage);
    },
});
const ram: SkillDef = {
    ...{ windup: 0.5, recovery: 1, moveFactor: 0, area: { range: 9, width: 1 } },
    carries: { by: 'dash', speed: () => 8, steering: 'none' },
    async execute(ctx) {
        while (ctx.isInUse()) {
            ctx.runOver(1, 10);
            await ctx.wait(0.05);
        }
    },
};
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', maxHealth: 100, skills: ['poke'] },
        ogre: { ...body, team: 'monsters', maxHealth: 100, skills: ['smash', 'ram'] },
    },
    skills: { poke: createBlow(0, 5, 40), smash: createBlow(WINDUP / 60, 4, 10), ram },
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
});

const START = 140;
/** An ogre attacks a hero, who hits it so many ticks later. Returns what the hero sees in every frame since. */
async function fight(lag: number, skill: 'smash' | 'ram', { hitsAfter = 0, away = 2 }) {
    const game = createGame(content, 'hero', () => 1, strictHost);
    game.world.handling = {
        setBack: { light: 0.1, heavy: 0.1, from: 0.03, onHeavy: 0.5, reels: 0.8, breaks: 0.3 },
        knock: { light: 0, heavy: 0 },
    };
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), content);
    const builder = createViewBuilder(content);
    game.join(far);
    const frames: {
        /** How far its attack is, or undefined if it is at none. */
        elapsed: number | undefined;
        isStruck: boolean;
        isHit: boolean;
        hangs: number;
        reels: boolean;
    }[] = [];
    for (let tick = 0; tick < START + 220; tick++) {
        const hero = game.world.actors.find(({ kind }) => kind === 'hero');
        if (tick === START && hero) {
            const { x, y } = hero.position;
            const ogre = spawnActor(game.world, content, 'ogre', { x: x + away, y });
            ogre.facing = Math.PI;
            ogre.action = { skill, elapsed: 0, executed: false, aim: { x, y } };
        }
        const input: ActorInput = {
            ...{ move: { x: 0, y: 0 }, aim: { x: 1000, y: 0 } },
            ...(tick === START + hitsAfter && { skill: 0 as const }),
        };
        if (!session.paused) session.tick(input);
        const { actors, events, time, arrived } = session.frame(session.paused ? 0 : 1 / 60, 1);
        builder.record(events, time, session.playerId, arrived);
        const view = builder.view(actors, { x: 0, y: 0 }, time);
        const shown = view.actors.find(({ kind }) => kind === 'ogre');
        const isAt = (id: number) => id === session.playerId;
        const { recoil } = shown ?? {};
        if (tick >= START)
            frames.push({
                elapsed: actors.find(({ kind }) => kind === 'ogre')?.action?.elapsed,
                isStruck: events.some((event) => event.type === 'hit' && isAt(event.target)),
                isHit: events.some((event) => event.type === 'hit' && isAt(event.source)),
                hangs: recoil ? Math.hypot(recoil.flinch.x, recoil.flinch.y) : 0,
                reels: (game.world.actors.find(({ kind }) => kind === 'ogre')?.reel?.left ?? 0) > 0,
            });
        await game.tick();
        vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
    }
    return frames;
}

const lags = [0, 100, 200];
it.each(lags)('nobody is hit by what they saw broken off, with %i ms of lag', async (lag) => {
    let broken = 0;
    let landed = 0;
    for (const [skill, away] of [
        ['smash', 2],
        ['ram', 4],
    ] as const)
        for (let hitsAfter = 20; hitsAfter < 75; hitsAfter += 3) {
            const frames = await fight(lag, skill, { hitsAfter, away });
            const last = frames.findLastIndex(({ elapsed }) => elapsed !== undefined);
            const struck = frames.findIndex(({ isStruck }) => isStruck);
            const { windup, recovery } = content.skills[skill]!;
            const isBroken = (frames[last]?.elapsed ?? 0) < (windup + recovery) * 60 - 5;
            if (isBroken) broken++;
            if (struck >= 0) landed++;
            // It may hit them on its way, but not once it is seen to have ended.
            if (isBroken && struck >= 0) expect(struck).toBeLessThanOrEqual(last + 1);
            const isWoundUp = (frames[last]?.elapsed ?? 0) >= windup * 60 - 3;
            if (!isWoundUp) expect(struck).toBe(-1);
        }
    expect(broken).toBeGreaterThan(10);
    expect(landed).toBeGreaterThan(1);
});

it.each(lags)('is seen to reel at once, until it recovers, with %i ms of lag', async (lag) => {
    const frames = await fight(lag, 'smash', { hitsAfter: 30 });
    const hit = frames.findIndex(({ isHit }) => isHit);
    expect(frames[hit + 8]?.hangs).toBeGreaterThan(0.7);
    const stands = frames.findIndex(({ hangs }, index) => index > hit + 8 && hangs < 0.1);
    const recovers = frames.findLastIndex(({ reels }) => reels);
    // In the picture, that comes as much later as the lag has it, with the buffer for uneven snapshots.
    const late = ((lag / 2) * 60) / 1000;
    expect(stands).toBeGreaterThan(recovers + late - 4);
    expect(stands).toBeLessThan(recovers + late + 10);
    // It hangs there all the while, and doesn't come back in between.
    for (const { hangs } of frames.slice(hit + 8, stands - 12)) expect(hangs).toBeGreaterThan(0.6);
});
