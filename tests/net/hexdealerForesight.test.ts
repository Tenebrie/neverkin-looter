import { SKILLED_LEVEL } from '../support/skilledLevel.ts';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import { content as gameContent } from '../../src/content/gameContent.ts';
import { CARDS } from '../../src/content/tarotCards.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createSnapshotDecoder } from '../../src/net/snapshot.ts';
import { createGame } from '../../src/server/game.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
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
        hexdealer: {
            ...gameContent.classes.hexdealer,
            skills: ['fiftyTwoPickup', 'judgement'],
        },
    },
};
const [PICKUP, JUDGEMENT] = [0, 1];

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

/** Plays with a whole client and server, and tells what was shown of her attacks and what the server made of them. */
async function play(lag: number, held: readonly string[], skill: number, ticks: number) {
    const game = createGame(content, 'hexdealer', () => 1, strictHost);
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), content);
    const [shown, dealt]: [string[], string[]] = [[], []];
    /** What her attacks do, without what bursts later by itself or what types leave behind. */
    const note = (event: SimEvent, notes: string[]) => {
        if (event.type === 'skill' && event.actor === session.playerId)
            notes.push(`${event.skill} ${event.hand ?? ''}`);
        if (event.type === 'hit' && event.source === session.playerId && !event.cause)
            notes.push(`hit ${event.hand ?? ''}`);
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
    const witch = game.world.actors.find(({ id }) => id === session.playerId);
    if (!witch) throw new Error('Nobody joined');
    const [mainHand, offHand] = held.map((kind) => ({ id: game.world.nextId++, kind }));
    witch.inventory = {
        bag: [],
        worn: { ...(mainHand && { mainHand }), ...(offHand && { offHand }) },
    };
    for (const card of CARDS) giveBuff(content, witch, card, witch.id);
    giveBuff(content, witch, 'fighting', witch.id);
    const { x, y } = witch.position;
    spawnActor(game.world, content, 'targetDummy', { x: x + 1.8, y });
    await run(60);
    await run(ticks, skill);
    await run(90);
    return { shown: shown.toSorted(), dealt: dealt.toSorted(), session, witch };
}

const HELD = [
    ['tarotDeck'],
    ['harbourCutlass'],
    ['flarePistol', 'flarePistol'],
    ['harbourCutlass', 'flarePistol'],
    ['ballastGun'],
    [],
];

it.each([0, 100].flatMap((lag) => HELD.map((held) => ({ lag, held }))))(
    'foresees every attack of 52 Pickup and what it spends, with $held and $lag ms of lag',
    async ({ lag, held }) => {
        const { shown, dealt, session, witch } = await play(lag, held, PICKUP, 100);
        // Three cards, and at least a hit for each.
        expect(dealt.length).toBeGreaterThanOrEqual(6);
        expect(shown).toEqual(dealt);
        for (const card of CARDS)
            expect([session.player?.buffs[card], witch.buffs[card]]).toEqual([
                undefined,
                undefined,
            ]);
    },
);

it.each([0, 100].flatMap((lag) => HELD.map((held) => ({ lag, held }))))(
    'foresees Judgement, with both weapons if there are two, with $held and $lag ms of lag',
    async ({ lag, held }) => {
        const { shown, dealt, session, witch } = await play(lag, held, JUDGEMENT, 3);
        expect(dealt.filter((one) => one.startsWith('judgement'))).toHaveLength(
            Math.max(1, held.length),
        );
        expect(shown).toEqual(dealt);
        const left = witch.cooldowns['judgement'] ?? 0;
        expect(left).toBeGreaterThan(5 * 60);
        expect(Math.abs((session.player?.cooldowns['judgement'] ?? 0) - left)).toBeLessThan(15);
    },
);
