import { SKILLED_LEVEL } from '../support/skilledLevel.ts';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import { content as gameContent } from '../../src/content/gameContent.ts';
import { RIBBONS } from '../../src/content/ribbons.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createSnapshotDecoder } from '../../src/net/snapshot.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const content: Content = {
    ...gameContent,
    room: { width: 60, height: 60 },
    // Every skill is open.
    levels: { ...gameContent.levels, start: SKILLED_LEVEL },
    classes: {
        ...gameContent.classes,
        dancer: {
            ...gameContent.classes.dancer,
            skills: ['ribbonLash', 'heartstrings', 'pirouette'],
        },
        warden: { ...gameContent.classes.warden, skills: ['naturalNuisance'] },
    },
};
const [LASH, HEARTSTRINGS, PIROUETTE, NUISANCE] = [0, 1, 2, 0];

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
    // Even lag, so that only prediction can differ.
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

interface Played {
    kind?: 'dancer' | 'warden';
    lag: number;
    held: readonly string[];
    skill: number;
    /** For how long she holds on to it. */
    ticks: number;
    /** How many of her ribbons hold on to the enemy before that. */
    out?: number;
}

/** Plays with a whole client and server, and tells what was shown of her attacks and what the server made of them. */
async function play({ kind = 'dancer', lag, held, skill, ticks, out = 0 }: Played) {
    const game = createGame(content, kind, () => 1, strictHost);
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), content);
    const [shown, dealt]: [string[], string[]] = [[], []];
    /** What her attacks do. What her ribbons do isn't foreseen, and nor is what types leave behind. */
    const note = (event: SimEvent, notes: string[]) => {
        if (event.type === 'skill' && event.actor === session.playerId)
            notes.push(`${event.skill} ${event.hand ?? ''}`);
        if (event.type === 'hit' && event.source === session.playerId && !event.cause)
            if (!event.unforeseen) notes.push(`hit ${event.hand ?? ''}`);
    };
    const decode = createSnapshotDecoder();
    const send = far.send.bind(far);
    game.join({
        ...far,
        send(data) {
            if (typeof data !== 'string')
                for (const { event } of decode(data).events) note(event, dealt);
            send(data);
        },
    });
    const run = async (count: number, asked?: number) => {
        for (let tick = 0; tick < count; tick++) {
            const input: ActorInput = {
                move: { x: 0, y: 0 },
                aim: { x: 1000, y: 0 },
                ...(asked !== undefined && { skill: asked }),
            };
            if (!session.paused) session.tick(input);
            for (const event of session.frame(session.paused ? 0 : 1 / 60, 1).events)
                note(event, shown);
            await game.tick();
            vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
        }
    };
    await run(60);
    const player = game.world.actors.find(({ id }) => id === session.playerId);
    if (!player) throw new Error('Nobody joined');
    const [mainHand, offHand] = held.map((kind) => ({ id: game.world.nextId++, kind }));
    player.inventory = {
        bag: [],
        worn: { ...(mainHand && { mainHand }), ...(offHand && { offHand }) },
    };
    const { x, y } = player.position;
    const enemy = spawnActor(game.world, content, 'targetDummy', { x: x + 1.8, y });
    game.world.ties = Array.from({ length: out }, () => ({
        ...{ id: game.world.nextId++, kind: 'held' as const, owner: player.id },
        ...{ from: { actor: player.id }, to: { actor: enemy.id } },
        ...{ since: game.world.tick, until: game.world.tick + 6000 },
    }));
    await run(60);
    await run(ticks, skill);
    await run(90);
    return { shown: shown.toSorted(), dealt: dealt.toSorted(), game, player, session };
}

const HELD = [
    ['silverNeedle'],
    ['harbourCutlass'],
    ['fencingFoil'],
    ['flarePistol', 'flarePistol'],
    ['harbourCutlass', 'flarePistol'],
    ['ballastGun'],
    [],
];

const EVERY = [0, 100].flatMap((lag) => HELD.map((held) => ({ lag, held })));

it.each(EVERY)(
    'foresees every attack of Ribbon Lash, with $held and $lag ms of lag',
    async ({ lag, held }) => {
        const { shown, dealt, game } = await play({ lag, held, skill: LASH, ticks: 150 });
        // A whole combo at least.
        expect(dealt.some((one) => /^ribbonLash\w*Heavy/.test(one))).toBe(true);
        expect(dealt.filter((one) => one.startsWith('hit')).length).toBeGreaterThanOrEqual(3);
        expect(shown).toEqual(dealt);
        expect(game.world.ties?.length).toBeGreaterThanOrEqual(4);
    },
);

it.each(EVERY)(
    'foresees every attack of Heartstrings, one for each ribbon, with $held and $lag ms of lag',
    async ({ lag, held }) => {
        const all = { lag, held, skill: HEARTSTRINGS, ticks: 120, out: 3 };
        const { shown, dealt, game, player, session } = await play(all);
        expect(dealt.filter((one) => one.startsWith('heartstrings'))).toHaveLength(3);
        expect(shown).toEqual(dealt);
        expect(game.world.ties).toEqual([]);
        for (const one of [player, session.player])
            expect(one?.buffs['dressed']?.stacks).toBe(RIBBONS);
    },
);

it.each(EVERY)(
    'foresees a Pirouette with one weapon at a time, with $held and $lag ms of lag',
    async ({ lag, held }) => {
        const { shown, dealt } = await play({ lag, held, skill: PIROUETTE, ticks: 3, out: 2 });
        expect(dealt.filter((one) => one.startsWith('pirouette'))).toHaveLength(1);
        expect(shown).toEqual(dealt);
    },
);

it.each(EVERY)(
    'foresees Natural Nuisance and its roots, with $held and $lag ms of lag',
    async ({ lag, held }) => {
        const all = { kind: 'warden', lag, held, skill: NUISANCE, ticks: 3 } as const;
        const { shown, dealt } = await play(all);
        const attacks = Math.max(1, held.length);
        expect(dealt.filter((one) => one.startsWith('naturalNuisance'))).toHaveLength(attacks);
        // The weapon's, and that of the roots, which come only once.
        expect(dealt.filter((one) => one.startsWith('hit')).length).toBeGreaterThan(attacks);
        expect(shown).toEqual(dealt);
    },
);
