import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import type { ClientMessage, ServerMessage } from '../../src/net/protocol.ts';
import type { Snapshot } from '../../src/net/snapshot.ts';
import { createSnapshotDecoder } from '../../src/net/snapshot.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import type { Content } from '../../src/sim/content.ts';
import type { ItemAction } from '../../src/sim/inventory.ts';
import type { Actor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const piece = { icon: '', shape: ['##'], wornOn: 'head' } as const;
/** Fixed content, so that the live game can change without these tests. */
const content: Content = {
    room: { width: 40, height: 40, entities: [{ kind: 'clerk', position: { x: 0, y: -3 } }] },
    actors: {},
    classes: {
        mage: {
            ...{ name: 'Mage', team: 'players', skills: [], bodies: ['small'] },
            look: { color: 0xffffff, light: { color: 0xffffff, intensity: 1, range: 1 } },
        },
    },
    bodies: {
        small: {
            ...{ radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, height: 2 },
            ...{ slots: [], size: { width: 1, height: 1 }, name: 'Small' },
        },
    },
    items: { cap: { ...piece, name: 'Cap' }, crown: { ...piece, name: 'Crown' } },
    skills: {},
    entities: {
        clerk: {
            reach: 6,
            interact: {
                ...{ name: 'Clerk', greeting: 'Yes?' },
                offers: [{ label: 'Open', opens: 'locker' }],
            },
        },
    },
};
const fewerItems = { cap: { ...piece, name: 'Cap' } };

let folder: string;
let path: string;
beforeEach(() => {
    folder = mkdtempSync(joinPath(tmpdir(), 'lockers-'));
    path = joinPath(folder, 'play.json');
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** A server that goes on from the file, as if after a restart. */
const start = (its = content) => {
    const file = createSaveFile(path, { log() {} });
    return createGame(its, undefined, () => 5, strictHost, undefined, undefined, {}, file);
};

/** Someone who plays a new character, or one that they have. */
function play(game: Game, key: string, character?: string) {
    let receive: (data: string) => void = () => {};
    let onClose = () => {};
    let playerId: number | undefined;
    let id = '';
    let seen: Snapshot | undefined;
    const decode = createSnapshotDecoder();
    const connection: Connection = {
        send(data) {
            if (typeof data !== 'string') {
                seen = decode(data);
                return;
            }
            const message = JSON.parse(data) as ServerMessage;
            if (message.type === 'welcome') ({ playerId, character: id = '' } = message);
        },
        close: () => onClose(),
        onMessage: (handler) => (receive = handler),
        onClose: (handler) => (onClose = handler),
    };
    game.join(connection, key);
    const send = (message: ClientMessage) => receive(JSON.stringify(message));
    const fresh = { name: 'Wren', class: 'mage', body: 'small', gender: 'nonbinary' } as const;
    send(
        character === undefined
            ? { type: 'create', character: fresh }
            : { type: 'play', id: character },
    );
    const getActor = (): Actor => {
        const actor = game.world.actors.find((other) => other.id === playerId);
        if (!actor) throw new Error('No actor');
        return actor;
    };
    let seq = 0;
    return {
        character: id,
        getActor,
        /** What the client was told about lockers. */
        getSeen: () => seen?.lockers,
        ask(item: ItemAction) {
            const input = { move: { x: 0, y: 0 }, aim: { x: 1, y: 1 }, item };
            send({ type: 'input', seq: ++seq, input });
        },
        async act(item: ItemAction) {
            this.ask(item);
            for (let ticks = 0; ticks < 4; ticks++) await game.tick();
        },
        /** Puts something new in the bag, and returns its id. */
        give(kind: string): number {
            const item = { id: game.world.nextId++, kind };
            const { bag = [], worn = {} } = getActor().inventory ?? {};
            const at = { x: 0, y: bag.length, turns: 0 } as const;
            getActor().inventory = { worn, bag: [...bag, { item, ...at }] };
            return item.id;
        },
        getBag: () => getActor().inventory?.bag.map(({ item }) => item.kind) ?? [],
        getLocker: () =>
            game.world.lockers?.[getActor().locker ?? -1]?.map(({ item }) => item.kind) ?? [],
        leave: () => onClose(),
    };
}

it('is one for all characters of a player, even at the same time, and nobody else sees it', async () => {
    const game = start();
    const [wren, second, friend] = [play(game, 'me'), play(game, 'me'), play(game, 'friend')];
    const cap = wren.give('cap');
    await wren.act({ type: 'move', item: cap });
    expect(wren.getBag()).toEqual([]);
    expect(second.getLocker()).toEqual(['cap']);
    expect(friend.getLocker()).toEqual([]);
    expect(Object.values(second.getSeen() ?? {}).flat()).toHaveLength(1);
    expect(Object.values(friend.getSeen() ?? {})).toEqual([[]]);
    await friend.act({ type: 'take', item: cap });
    expect(second.getLocker()).toEqual(['cap']);

    // Both reach for it in the same tick, and one gets it.
    wren.ask({ type: 'move', item: cap });
    await second.act({ type: 'move', item: cap });
    expect([...wren.getBag(), ...second.getBag()]).toEqual(['cap']);
    expect(wren.getLocker()).toEqual([]);
});

it('takes what is in hand when the bag is full, rather than the ground', async () => {
    const game = start();
    const wren = play(game, 'me');
    const fill = () => {
        const bag = Array.from({ length: 36 }, (_, index) => ({
            item: { id: game.world.nextId++, kind: 'cap' },
            ...{ x: (index % 6) * 2, y: Math.floor(index / 6), turns: 0 as const },
        }));
        const held = { id: game.world.nextId++, kind: 'crown' };
        wren.getActor().inventory = { worn: {}, bag, held };
    };
    fill();
    await wren.act({ type: 'stow' });
    expect(wren.getActor().inventory?.held).toBeUndefined();
    expect(wren.getLocker()).toEqual(['crown']);
    expect(game.world.drops).toEqual([]);
    // Away from the clerk, there is only the ground.
    fill();
    wren.getActor().position = { x: 0, y: 15 };
    await wren.act({ type: 'stow' });
    expect(wren.getLocker()).toEqual(['crown']);
    expect(game.world.drops.map(({ item }) => item.kind)).toEqual(['crown']);
});

it('is still shared in a reported world, where every window is a player of its own', () => {
    const game = start();
    const [wren, second] = [play(game, 'me'), play(game, 'me')];
    wren.give('cap');
    const world = structuredClone(game.world);
    const cap = { id: world.nextId++, kind: 'cap' };
    world.lockers = { [wren.getActor().locker ?? -1]: [{ item: cap, x: 0, y: 0, turns: 0 }] };
    expect(second.getActor().locker).toBe(wren.getActor().locker);
    const replayed = createGame(content, 'mage', () => 5, strictHost, undefined, world);
    expect(play(replayed, 'me').getLocker()).toEqual(['cap']);
    expect(play(replayed, 'me').getLocker()).toEqual(['cap']);
});

it('only opens at the clerk', async () => {
    const game = start();
    const wren = play(game, 'me');
    const cap = wren.give('cap');
    wren.getActor().position = { x: 0, y: 15 };
    await wren.act({ type: 'move', item: cap });
    expect(wren.getBag()).toEqual(['cap']);
    wren.getActor().position = { x: 0, y: 0 };
    await wren.act({ type: 'move', item: cap });
    expect(wren.getLocker()).toEqual(['cap']);
});

it('keeps what is in it over a restart, also what this version of the game lacks', async () => {
    let game = start();
    const wren = play(game, 'me');
    for (const kind of ['cap', 'crown']) await wren.act({ type: 'move', item: wren.give(kind) });
    game.save();

    game = start({ ...content, items: fewerItems });
    expect(play(game, 'me', wren.character).getLocker()).toEqual(['cap']);
    // Again after everyone was gone for a while, which reads it once more.
    game.save();
    game = start({ ...content, items: fewerItems });
    const other = play(game, 'me');
    expect(other.getLocker()).toEqual(['cap']);
    other.leave();

    game = start();
    expect(play(game, 'me', wren.character).getLocker().sort()).toEqual(['cap', 'crown']);
});

it('stays when the character that filled it is deleted, and in saves of those who are away', async () => {
    let game = start();
    const wren = play(game, 'me');
    await wren.act({ type: 'move', item: wren.give('cap') });
    wren.leave();
    game = start();
    play(game, 'friend');
    game.save();
    const save = JSON.parse(readFileSync(path, 'utf8')) as { players: { characters: object[] }[] };
    for (const player of save.players) player.characters = [];
    writeFileSync(path, JSON.stringify(save));
    game = start();
    expect(play(game, 'me').getLocker()).toEqual(['cap']);
});

it('leaves in the file what makes no sense, and makes room for what overlaps', () => {
    const game = start();
    play(game, 'me').leave();
    const save = JSON.parse(readFileSync(path, 'utf8')) as { players: object[] };
    const bag = { x: 0, y: 0, turns: 0 };
    const locker = [{ kind: 'cap', bag }, { kind: 'cap', bag }, { nonsense: true }];
    save.players = save.players.map((player) => ({ ...player, locker }));
    writeFileSync(path, JSON.stringify(save));
    const next = start();
    expect(play(next, 'me').getLocker()).toEqual(['cap', 'cap']);
    next.save();
    expect(readFileSync(path, 'utf8')).toContain('nonsense');
});
