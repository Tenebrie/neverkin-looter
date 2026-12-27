import { beforeEach, expect, it } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import type { Game, IssueReport, TerminalAccess } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import { gameCommands, worldCommands } from '../../src/terminal/allWorldCommands.ts';
import { strictHost } from '../support/host.ts';

const look = { color: 0xffffff, light: { color: 0xffffff, intensity: 1, range: 1 } };
const shape = {
    ...{ radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, height: 2 },
    ...{ slots: [], size: { width: 6, height: 4 } },
};
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {},
    classes: { mage: { name: 'Mage', team: 'players', skills: [], bodies: ['tall'], look } },
    bodies: { tall: { ...shape, name: 'Tall' } },
    items: {},
    skills: {},
};
const wren = { name: 'Wren', class: 'mage', body: 'tall', gender: 'female' };

/** Someone who has a character to choose first. */
function visit(game: Game) {
    let receive: (data: string) => void = () => {};
    const told: ServerMessage[] = [];
    const connection: Connection = {
        send(data) {
            if (typeof data === 'string') told.push(JSON.parse(data) as ServerMessage);
        },
        close() {},
        onMessage: (handler) => (receive = handler),
        onClose() {},
    };
    game.join(connection, 'me');
    const send = (message: object) => receive(JSON.stringify(message));
    const listAnswers = () => told.filter((one) => one.type === 'answer');
    return {
        ...{ told, send, listAnswers },
        run(line: string) {
            send({ type: 'command', id: 1, line, aim: { x: 0, y: 0 } });
            return listAnswers().at(-1);
        },
    };
}

let reports: IssueReport[];
const start = (terminal: TerminalAccess | undefined) =>
    createGame(
        ...([content, undefined, () => 5, strictHost] as const),
        {
            ...{ record() {}, report() {} },
            saveReport(report) {
                reports.push(report);
                return 'saved';
            },
        },
        undefined,
        terminal,
    );
beforeEach(() => (reports = []));

it('keeps a report of someone who has no character yet', () => {
    const visitor = visit(start({}));
    visitor.send({
        ...{ type: 'report', note: 'cut off', image: 'data:image/jpeg;base64,AAAA' },
        client: { window: '1x1' },
    });
    expect(visitor.told.at(-1)).toEqual({ type: 'reportSaved', name: 'saved' });
    expect(reports).toMatchObject([{ note: 'cut off', client: { window: '1x1' } }]);
    expect(reports[0]).not.toHaveProperty('player');
});

it('offers them the terminal only where there is one', () => {
    const isOffered = (terminal: TerminalAccess | undefined) =>
        visit(start(terminal)).told.some(({ type }) => type === 'terminal');
    expect(isOffered({})).toBe(true);
    expect(isOffered(undefined)).toBe(false);
    expect(visit(start(undefined)).run('reset')).toMatchObject({
        lines: ['Commands are for development only'],
        failed: true,
    });
});

it('runs commands about the game, and says which need a character', () => {
    const visitor = visit(start({}));
    expect(visitor.run('reset')).toMatchObject({ done: true });
    const others = worldCommands.filter(
        ({ name }) => !gameCommands.some((one) => one.name === name),
    );
    expect(others.length).toBeGreaterThan(0);
    for (const { name } of others)
        expect(visitor.run(name)).toMatchObject({
            lines: [`You need a character for ${name}. Step into town first`],
            failed: true,
        });
    expect(visitor.run('nonsense')?.lines[0]).toContain('There is no command "nonsense"');
});

it('still answers those who stepped into town meanwhile', async () => {
    let finish: (name: string) => void = () => {};
    const switchTo = () => new Promise<string>((resolve) => (finish = resolve));
    const visitor = visit(start({ builds: { list: () => Promise.resolve([]), switchTo } }));
    visitor.run('branch dancer');
    visitor.send({ type: 'create', character: wren });
    expect(visitor.told.map(({ type }) => type)).toContain('welcome');
    finish('dancer');
    await expect
        .poll(() => visitor.listAnswers().at(-1))
        .toMatchObject({ lines: ['Switching to dancer'], done: true });
});
