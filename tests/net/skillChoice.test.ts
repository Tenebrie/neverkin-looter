import { expect, it } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { parseClientMessage } from '../../src/net/protocol.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const skill = {
    ...{ windup: 0.1, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 } },
    execute() {},
};
const body = {
    radius: 0.5,
    moveSpeed: 5,
    acceleration: 50,
    maxHealth: 40,
    team: 'players' as const,
};
const content: Content = {
    room: { width: 40, height: 40 },
    actors: { hero: { ...body, skills: ['jab', 'kick'], dodge: 'roll' } },
    skills: { jab: skill, kick: skill, roll: skill },
};
const still: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } };
const swapped = { 0: 'kick', 1: 'jab', dodge: 'roll' };

function join(game: Game, key: string) {
    const handlers: ((data: Message) => void)[] = [() => {}, () => {}];
    let onClose = () => {};
    const end = (own: number): Connection => ({
        send: (data) => handlers[1 - own]?.(data),
        close: () => onClose(),
        onMessage: (handler) => (handlers[own] = handler),
        onClose: (handler) => {
            if (own === 1) onClose = handler;
        },
    });
    const near = end(0);
    const far = end(1);
    const session = createSession(near, content);
    game.join(far, key);
    const actor = () => game.world.actors.find(({ id }) => id === session.playerId);
    return { session, actor, leave: () => near.close() };
}

it('keeps a choice over a visit, and tells others of it', async () => {
    const game = createGame(content, 'hero', () => 1, strictHost);
    const [first, second] = [join(game, 'a'), join(game, 'b')];
    for (let i = 0; i < 10; i++) {
        first.session.tick(i === 5 ? { ...still, skillChoice: swapped } : still);
        second.session.tick(still);
        await game.tick();
    }
    expect(first.actor()?.chosenSkills).toEqual(swapped);
    expect(second.session.player?.chosenSkills).toBeUndefined();
    first.leave();
    const again = join(game, 'a');
    for (let i = 0; i < 10; i++) {
        again.session.tick(still);
        second.session.tick(still);
        await game.tick();
    }
    expect(again.session.player?.chosenSkills).toEqual(swapped);
});

it('keeps a choice that was made while the server was silent for a moment', async () => {
    const game = createGame(content, 'hero', () => 1, strictHost);
    const { session, actor } = join(game, 'a');
    const play = async (ticks: number) => {
        for (let i = 0; i < ticks; i++) {
            session.tick(still);
            await game.tick();
        }
    };
    await play(10);
    for (let i = 0; i < 150; i++) session.tick(still);
    expect(session.isWaiting).toBe(true);
    // As `main.ts` does, which asks the menu for its choice only once.
    session.tick({ ...still, skillChoice: swapped });
    await play(200);
    expect(session.isWaiting).toBe(false);
    expect(actor()?.chosenSkills).toEqual(swapped);
});

it('keeps a choice of someone who leaves before the game goes on', async () => {
    const game = createGame(content, 'hero', () => 1, strictHost);
    const { session, actor } = join(game, 'a');
    for (let i = 0; i < 10; i++) {
        session.tick(still);
        await game.tick();
    }
    session.setMenu(true);
    for (let i = 0; i < 5; i++) await game.tick();
    expect(session.paused).toBe(true);
    session.tick({ ...still, skillChoice: swapped });
    await game.tick();
    expect(session.paused).toBe(true);
    expect(actor()?.chosenSkills).toEqual(swapped);
});

it('takes nothing but names in slots from a message', () => {
    const parse = (skillChoice: unknown) =>
        parseClientMessage(
            JSON.stringify({ type: 'input', seq: 1, input: { ...still, skillChoice } }),
        );
    for (const wrong of [null, 'jab', 7, { 0: 5 }, { 0: 'constructor' }, { 0: null }])
        expect(parse(wrong)).toBeUndefined();
    expect(parse({ 0: 'kick', recall: 'jab', 9: 'jab' })).toMatchObject({
        input: { skillChoice: { 0: 'kick' } },
    });
});
