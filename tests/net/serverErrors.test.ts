import { expect, it, vi } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import { strictHost } from '../support/host.ts';

// Whatever goes wrong inside the server, everyone else plays on.

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50 },
            ...{ maxHealth: 10, skills: [] },
        },
    },
    skills: {},
};
const report = JSON.stringify({
    ...{ type: 'report', note: '', client: {} },
    image: 'data:image/jpeg;base64,',
});

function setup(broken: { isTickBroken: boolean }, onError: (error: unknown) => void) {
    const monitor = {
        record(name: string) {
            if (broken.isTickBroken && name === 'actors') throw new Error('tick');
        },
        report() {},
        saveReport(): string {
            throw new Error('report');
        },
    };
    const game = createGame(content, 'hero', () => 1, { ...strictHost, onError }, monitor);
    let receive: (data: string) => void = () => {};
    const connection: Connection = {
        ...{ send() {}, close() {}, onClose() {} },
        onMessage: (handler) => (receive = handler),
    };
    game.join(connection, 'me');
    return { game, send: (data: string) => receive(data) };
}

it('reports a tick that throws, and goes on with the next', async () => {
    const [broken, onError] = [{ isTickBroken: true }, vi.fn()];
    const { game } = setup(broken, onError);
    const { tick } = game.world;
    await game.tick();
    expect(onError).toHaveBeenCalledExactlyOnceWith(new Error('tick'));
    broken.isTickBroken = false;
    await game.tick();
    expect(game.world.tick).toBe(tick + 1);
    expect(onError).toHaveBeenCalledOnce();
});

it('reports a change that throws, between ticks and after one, without losing the others', async () => {
    const onError = vi.fn();
    const { game, send } = setup({ isTickBroken: false }, onError);
    send(report);
    expect(onError).toHaveBeenCalledExactlyOnceWith(new Error('report'));
    const ticking = game.tick();
    send(report);
    send(report);
    expect(onError).toHaveBeenCalledOnce();
    await ticking;
    expect(onError).toHaveBeenCalledTimes(3);
});

it('still throws what a strict host throws', async () => {
    const { game } = setup({ isTickBroken: true }, strictHost.onError);
    await expect(game.tick()).rejects.toThrow('tick');
});
