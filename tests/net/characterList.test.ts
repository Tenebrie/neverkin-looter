import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import { MAX_CHARACTERS, MAX_PLAYERS } from '../../src/net/protocol.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import { migrations } from '../../src/server/migrations/allMigrations.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import type { Content } from '../../src/sim/content.ts';
import type { Actor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const look = { color: 0xffffff, light: { color: 0xffffff, intensity: 1, range: 1 } };
const shape = {
    ...{ radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, height: 2 },
    ...{ slots: [], size: { width: 1, height: 1 } },
};
/** Fixed content, so that the live game can change without these tests. */
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {},
    classes: {
        mage: { name: 'Mage', team: 'players', skills: [], bodies: ['small', 'tall'], look },
        knight: { name: 'Knight', team: 'players', skills: [], bodies: ['tall'], look },
    },
    bodies: { small: { ...shape, name: 'Small' }, tall: { ...shape, name: 'Tall' } },
    skills: {},
    levels: { thresholds: [100, 300], worth: { ordinary: 1, ranks: {} } },
};

let folder: string;
let path: string;
beforeEach(() => {
    folder = mkdtempSync(joinPath(tmpdir(), 'characters-'));
    path = joinPath(folder, 'play.json');
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** A server where players choose, which goes on from the file as if after a restart. */
const start = () => {
    const file = createSaveFile(path, { log() {} });
    return createGame(content, undefined, () => 5, strictHost, undefined, undefined, {}, file);
};
const readFile = () =>
    JSON.parse(readFileSync(path, 'utf8')) as { players: { characters: object[] }[] };
const writeCharacters = (...characters: object[]) => {
    const world = { openRiftLevel: 1, discovered: [], drops: [] };
    const players = [{ key: 'me', characters }];
    const done = migrations.map(({ name }) => name);
    writeFileSync(path, JSON.stringify({ migrations: done, world, players, leftOver: [] }));
};

const wren = { name: 'Wren', class: 'mage', body: 'tall', gender: 'nonbinary' };

function connect(game: Game, key?: string, page?: string) {
    let receive: (data: string) => void = () => {};
    let onClose = () => {};
    const told: ServerMessage[] = [];
    let isClosed = false;
    const close = () => {
        if (isClosed) return;
        isClosed = true;
        onClose();
    };
    const connection: Connection = {
        send(data) {
            if (typeof data === 'string') told.push(JSON.parse(data) as ServerMessage);
        },
        close,
        onMessage: (handler) => (receive = handler),
        onClose: (handler) => (onClose = handler),
    };
    game.join(connection, key, page === undefined ? {} : { page });
    const send = (message: unknown) => receive(JSON.stringify(message));
    const getLast = <Type extends ServerMessage['type']>(type: Type) =>
        told.findLast((one): one is Extract<ServerMessage, { type: Type }> => one.type === type);
    return {
        told,
        send,
        close,
        create: (character: unknown = wren) => send({ type: 'create', character }),
        play: (id: unknown) => send({ type: 'play', id }),
        run: (line: string) => send({ type: 'command', id: 1, line, aim: { x: 0, y: 0 } }),
        welcome: () => getLast('welcome'),
        /** What there is to choose from, as last told. */
        choice: () => getLast('characters'),
        actor(): Actor | undefined {
            const id = getLast('welcome')?.playerId;
            return game.world.actors.find((actor) => actor.id === id);
        },
        isClosed: () => isClosed,
    };
}

/** Someone who plays a new character. */
function begin(game: Game, key = 'me', page?: string, character: object = wren) {
    const player = connect(game, key, page);
    player.create(character);
    const id = player.welcome()?.character;
    if (id === undefined) throw new Error('Not let in');
    return { ...player, id };
}

describe('someone who connects', () => {
    it('gets their list, and has no actor until they create a character', () => {
        const game = start();
        const me = connect(game, 'me');
        expect(me.told).toEqual([{ type: 'characters', list: [], canCreate: true }]);
        expect(game.world.actors).toEqual([]);

        me.create({ ...wren, name: '  Wren ' });
        const { playerId, character } = me.welcome() ?? {};
        expect(character).toEqual(expect.any(String));
        const { class: kind, ...rest } = wren;
        expect(game.world.actors).toMatchObject([{ id: playerId, kind, ...rest }]);
        // It is in the file at once.
        expect(readFile().players).toMatchObject([
            { key: 'me', characters: [{ id: character, ...wren }] },
        ]);
    });

    it('is turned away without a key, as nothing could be theirs', () => {
        expect(connect(start()).isClosed()).toBe(true);
    });

    it('only sees their own characters, and can only play those', () => {
        const game = start();
        const { id } = begin(game, 'you');
        const me = connect(game, 'me');
        expect(me.choice()?.list).toEqual([]);
        me.play(id);
        expect(me.choice()?.refused).toBe('unknown');
        expect(me.welcome()).toBeUndefined();
    });

    it('goes on with any of their characters, as each was', () => {
        const game = start();
        const first = begin(game);
        Object.assign(first.actor() ?? {}, { experience: 150 });
        first.close();
        const second = begin(game, 'me', undefined, { ...wren, name: 'Ash', class: 'knight' });
        second.close();

        for (const its of [game, start()]) {
            const me = connect(its, 'me');
            expect(me.choice()?.list).toEqual([
                { id: first.id, ...wren, level: 2 },
                { id: second.id, ...wren, name: 'Ash', class: 'knight', level: 1 },
            ]);
            me.play(first.id);
            expect(me.welcome()).toMatchObject({ character: first.id, isBack: true });
            expect(me.actor()).toMatchObject({ name: 'Wren', kind: 'mage', experience: 150 });
            me.close();
        }
        expect(readFile().players[0]?.characters).toHaveLength(2);
    });

    it('can’t have more characters than the limit, counting those of other versions', () => {
        const other = { id: 'x', class: 'bard', experience: 0, items: [] };
        writeCharacters(
            ...Array.from({ length: MAX_CHARACTERS - 1 }, (_, n) => ({ ...other, id: `${n}` })),
        );
        const game = start();
        const me = connect(game, 'me');
        expect(me.choice()).toMatchObject({ list: [], canCreate: true });
        me.create();
        const again = connect(game, 'me');
        expect(again.choice()?.canCreate).toBe(false);
        again.create();
        expect(again.choice()?.refused).toBe('tooMany');
        expect(again.welcome()).toBeUndefined();
        expect(readFile().players[0]?.characters).toHaveLength(MAX_CHARACTERS);
    });

    it('hears that the game is full, and gets in once someone leaves', () => {
        const game = start();
        const others = Array.from({ length: MAX_PLAYERS }, (_, n) => begin(game, `friend${n}`));
        const me = connect(game, 'me');
        me.create();
        expect(me.choice()).toMatchObject({ refused: 'full', list: [] });
        others[0]?.close();
        me.create();
        expect(me.welcome()).toBeDefined();
    });
});

describe('two windows of a browser', () => {
    it('can’t play the same character, and see when it is free', () => {
        const game = start();
        const first = begin(game);
        const second = connect(game, 'me');
        expect(second.choice()?.list).toMatchObject([{ id: first.id, isPlayed: true }]);
        second.play(first.id);
        expect(second.choice()?.refused).toBe('played');
        expect(second.welcome()).toBeUndefined();
        expect(first.isClosed()).toBe(false);

        first.close();
        const { list: [free] = [], refused } = second.choice() ?? {};
        expect([free?.isPlayed, refused]).toEqual([undefined, undefined]);
        second.play(first.id);
        expect(second.welcome()?.character).toBe(first.id);
    });

    it('that ask for it at the same moment: one gets it', async () => {
        const game = start();
        const { id, close } = begin(game);
        close();
        const both = [connect(game, 'me'), connect(game, 'me')];
        const tick = game.tick();
        for (const one of both) one.play(id);
        await tick;
        expect(both.map((one) => one.welcome()?.character)).toEqual([id, undefined]);
        expect(both[1]?.choice()?.refused).toBe('played');
        expect(game.world.actors).toHaveLength(1);
    });

    it('play a character each', () => {
        const game = start();
        const [first, second] = [begin(game), begin(game)];
        expect(first.id).not.toBe(second.id);
        expect(game.world.actors).toHaveLength(2);
    });
});

describe('a page that connects again', () => {
    it('goes back in with the same character, also before the server noticed that it was gone', () => {
        const game = start();
        const first = begin(game, 'me', 'page');
        const actor = first.actor();
        Object.assign(actor ?? {}, { experience: 120, position: { x: 7, y: 3 } });

        const back = connect(game, 'me', 'page');
        expect(first.told.at(-1)).toEqual({ type: 'replaced' });
        expect(first.isClosed()).toBe(true);
        expect(back.choice()?.list).toEqual([{ id: first.id, ...wren, level: 2 }]);
        back.play(first.id);
        expect(back.welcome()).toMatchObject({ playerId: actor?.id, isBack: true });
        expect(back.actor()).toMatchObject({ experience: 120, position: { x: 7, y: 3 } });
        expect(game.world.actors).toHaveLength(1);
    });

    it('takes its place while it was choosing, too', () => {
        const game = start();
        const first = connect(game, 'me', 'page');
        const back = connect(game, 'me', 'page');
        expect(first.isClosed()).toBe(true);
        first.create();
        expect(first.welcome()).toBeUndefined();
        back.create();
        expect(back.welcome()).toBeDefined();
        expect(game.world.actors).toHaveLength(1);
    });
});

describe('messages', () => {
    it.each([
        ['no character', null],
        ['a list', [wren]],
        ['no name', { ...wren, name: undefined }],
        ['an empty name', { ...wren, name: '  ' }],
        ['a name that is no text', { ...wren, name: ['Wren'] }],
        ['a long name', { ...wren, name: 'x'.repeat(25) }],
        ['a name with a line break', { ...wren, name: 'a\nb' }],
        ['another gender', { ...wren, gender: 'none' }],
        ['a class that is no name', { ...wren, class: 3 }],
        ['a class by the name of something else', { ...wren, class: 'constructor' }],
        ['no body', { ...wren, body: undefined }],
    ])('with %s are ignored', (_, character) => {
        const game = start();
        const me = connect(game, 'me');
        me.create(character);
        expect(me.told).toHaveLength(1);
        expect(game.world.actors).toEqual([]);
    });

    it.each([
        ['an unknown class', { ...wren, class: 'bard' }],
        ['an unknown body', { ...wren, body: 'winged' }],
        ['a body that the class can’t have', { ...wren, class: 'knight', body: 'small' }],
    ])('with %s are refused', (_, character) => {
        const game = start();
        const me = connect(game, 'me');
        me.create(character);
        expect(me.choice()?.refused).toBe('unknown');
        expect(game.world.actors).toEqual([]);
    });

    it('of players do nothing before there is a character, and choosing does nothing after', () => {
        const game = start();
        const me = connect(game, 'me');
        me.send({ type: 'menu', open: true });
        me.send({ type: 'class', kind: 'knight' });
        me.run('level 2');
        for (const id of [undefined, 5, '', 'x'.repeat(1000)]) me.play(id);
        expect(me.welcome()).toBeUndefined();
        expect(game.world.actors).toEqual([]);

        me.create();
        me.create();
        // The class is for good.
        me.send({ type: 'class', kind: 'knight' });
        expect(game.world.actors).toMatchObject([{ kind: 'mage' }]);
        expect(readFile().players[0]?.characters).toHaveLength(1);
    });
});

describe('the file', () => {
    it('keeps characters that this version can’t play, and doesn’t list them', () => {
        const odd = [
            { id: 'a', class: 'bard', experience: 9, items: [], song: 1 },
            { id: 'b', class: 'mage', body: 'winged', experience: 9, items: [] },
            17,
        ];
        writeCharacters(...odd.map((one) => one as object));
        const { id, close } = begin(start());
        close();
        expect(readFile().players[0]?.characters).toMatchObject([...odd, { id }]);
        const me = connect(start(), 'me');
        expect(me.choice()?.list.map((one) => one.id)).toEqual([id]);
        me.play('a');
        expect(me.choice()?.refused).toBe('unknown');
    });

    it('that gives two characters one id, or none, still has them all', () => {
        const one = { class: 'mage', experience: 0, items: [] };
        writeCharacters({ id: 'a', ...one }, { id: 'a', ...one }, one);
        const ids = connect(start(), 'me')
            .choice()
            ?.list.map(({ id }) => id);
        expect(new Set(ids).size).toBe(3);
        expect(ids?.[0]).toBe('a');
    });

    it('starts over with the same character after a reset', () => {
        const me = begin(start());
        Object.assign(me.actor() ?? {}, { experience: 150 });
        me.run('reset');
        const { class: kind, ...rest } = wren;
        expect(me.actor()).toMatchObject({ kind, ...rest, experience: 0 });
        expect(readFile().players[0]?.characters).toMatchObject([{ id: me.id, ...wren }]);
    });

    it('sends those back to their list whom the loaded one doesn’t know', () => {
        const game = start();
        const first = begin(game, 'me', 'page');
        first.run('save early');
        const second = begin(game, 'you');
        first.run('load early');
        expect([first.isClosed(), second.isClosed()]).toEqual([false, true]);
        expect(game.world.actors).toMatchObject([{ id: first.welcome()?.playerId }]);
        expect(connect(game, 'you').choice()?.list).toEqual([]);
    });
});

it('tells everyone who is choosing when the server restarts', () => {
    const game = start();
    const me = connect(game, 'me');
    game.announceRestart();
    expect(me.told.at(-1)).toEqual({ type: 'restarting' });
});
