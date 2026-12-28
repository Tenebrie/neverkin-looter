import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Connection } from '../net/connection.ts';
import type { Content } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';
import type { PlayedWorld } from './playedWorld.ts';
import { createPlayedWorld } from './playedWorld.ts';
import type { Session } from './session.ts';
import { createWorldConnection } from './worldConnection.ts';

const content = { actors: {}, skills: {}, buffs: {}, entities: {} } as unknown as Content;
const rat = { id: 3, kind: 'rat', health: 5, position: { x: 1, y: 2 } } as Actor;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setUp(state: { isRestarting?: boolean; isReplaced?: boolean } = {}) {
    const log: string[] = [];
    /** What each connection does once it is lost. */
    const losses: (() => void)[] = [];
    const world = createWorldConnection({
        open() {
            const close = () => log.push('closed');
            const onClose = (handle: () => void) => losses.push(handle);
            return { close, onClose } as unknown as Connection;
        },
        enter: () =>
            createPlayedWorld(content, {
                ...{ isRestarting: false, isReplaced: false, ...state },
                world: { drops: [], actors: [rat], plainEntities: [] },
            } as unknown as Session),
        onConnected: () => log.push('connected'),
        onLeaving: () => log.push('leaving'),
        onReconnecting: () => log.push('reconnecting'),
        onRestarted: () => log.push('restarted'),
    });
    world.connect();
    /** Loses the connection that was made last, or an earlier one. */
    const lose = (index = losses.length - 1) => losses[index]?.();
    return { world, log, lose };
}

const getPlayed = ({ played }: { played: PlayedWorld | undefined }): PlayedWorld => {
    if (!played) throw new Error('Nothing is played');
    return played;
};

/**
 * Everything that a connection can leave behind. A new field has to be here as well, or it doesn't compile, unless it is
 * only a function.
 */
const USED: {
    [
        Key in keyof PlayedWorld as PlayedWorld[Key] extends (...args: never[]) => unknown
            ? never
            : Key
    ]: (played: PlayedWorld) => void;
} = {
    session: () => {},
    viewBuilder: () => {},
    hitMoments: () => {},
    lockOn: ({ lockOn }) => lockOn.update(true, rat, [rat]),
    lockOnMark: () => {},
    aimEase: ({ aimEase }) => aimEase.update({ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 5 }),
    pressAim: ({ pressAim }) => pressAim.press('dodge', { at: { x: 1, y: 1 } }),
    fight: () => {},
    ownBars: ({ ownBars }) => ownBars.update({ health: 1 }, true, 1),
    walkToGoal: ({ walkToGoal }) => walkToGoal.start({ type: 'mount', id: rat.id }),
    hasAsked: (played) => (played.hasAsked = true),
    isGoingBack: (played) => (played.isGoingBack = true),
    wasPlaying: (played) => (played.wasPlaying = true),
    playedCharacter: (played) => (played.playedCharacter = 'someone'),
    shownActors: (played) => (played.shownActors = [rat]),
    pointedAt: (played) => (played.pointedAt = rat),
    pointedAlly: (played) => (played.pointedAlly = rat),
    lockedOn: (played) => (played.lockedOn = rat),
    isInFight: (played) => (played.isInFight = true),
    wasWalking: (played) => (played.wasWalking = true),
    asked: (played) => (played.asked = { slot: 'dodge', during: undefined }),
    itemActions: ({ itemActions }) => itemActions.push({ type: 'take', item: 1 }),
    askedFor: (played) => (played.askedFor = { id: 1, droppedAt: 1 }),
    rideWish: (played) => (played.rideWish = 'off'),
    asking: (played) => (played.asking = 1),
    chosen: (played) => (played.chosen = { choice: 1 }),
    landed: (played) => (played.landed = new Set([1])),
    seenItems: (played) => (played.seenItems = [1]),
    remarks: ({ remarks }) => remarks.set(1, { text: 'Hello', until: 10 }),
    staring: ({ staring }) => staring.set(1, { actor: 1, until: 10 }),
};

/** What a world says of itself, without what is only known by using it. */
const describePlayed = (played: PlayedWorld) =>
    Object.fromEntries(
        Object.entries(played).filter(
            ([, value]) =>
                typeof value !== 'function' &&
                (typeof value !== 'object' ||
                    Array.isArray(value) ||
                    value instanceof Map ||
                    value instanceof Set),
        ),
    );

it.each(['lost', 'left'])('starts with nothing from a connection that was %s', (how) => {
    const { world, lose } = setUp();
    const first = getPlayed(world);
    const atFirst = structuredClone(describePlayed(first));
    for (const use of Object.values(USED)) use(first);
    expect(describePlayed(first)).not.toEqual(atFirst);

    if (how === 'left') world.leave();
    else {
        lose();
        vi.runAllTimers();
    }
    const second = getPlayed(world);
    expect(describePlayed(second)).toEqual(atFirst);
    // What keeps its state to itself is new as a whole.
    for (const [key, value] of Object.entries(second))
        if ((typeof value === 'object' && value !== null) || typeof value === 'function')
            expect(value, key).not.toBe(first[key as keyof PlayedWorld]);
    expect(second.walkToGoal.destination).toBeUndefined();
    expect(second.lockOn.update(true, undefined, [rat])).toBeUndefined();
    const pointer = { x: 0, y: 5 };
    expect(second.aimEase.update({ x: 0, y: 0 }, undefined, pointer)).toBe(pointer);
    expect(second.ownBars.update({ health: 1 }, false, 0)).toBe(0);
});

it('stops walking as soon as the connection is lost, and connects again a moment later', () => {
    const { world, log, lose } = setUp();
    const { walkToGoal } = getPlayed(world);
    walkToGoal.start({ type: 'mount', id: rat.id });
    expect(walkToGoal.destination).toBeDefined();
    lose();
    expect(walkToGoal.destination).toBeUndefined();
    expect(log).toEqual(['connected']);
    vi.runAllTimers();
    expect(log).toEqual(['connected', 'reconnecting', 'connected']);
});

it('connects only once for whoever leaves before it has connected again', () => {
    const { world, log, lose } = setUp();
    lose();
    world.leave();
    vi.runAllTimers();
    expect(log).toEqual(['connected', 'closed', 'leaving', 'connected']);
});

it('connects again at once after leaving, and only once', () => {
    const { world, log, lose } = setUp();
    world.leave();
    expect(log).toEqual(['connected', 'closed', 'leaving', 'connected']);
    const { walkToGoal } = getPlayed(world);
    walkToGoal.start({ type: 'mount', id: rat.id });
    // It hears of its own end late, when the next one has begun.
    lose(0);
    vi.runAllTimers();
    expect(log).toHaveLength(4);
    expect(walkToGoal.destination).toBeDefined();
});

it('leaves a server alone that restarts, or that goes on with another tab', () => {
    for (const [state, expected] of [
        [{ isRestarting: true }, ['connected', 'restarted']],
        [{ isReplaced: true }, ['connected']],
    ] as const) {
        const { log, lose } = setUp(state);
        lose();
        vi.runAllTimers();
        expect(log).toEqual(expected);
    }
});
