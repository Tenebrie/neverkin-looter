import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Connection, Message } from '../../src/net/connection.ts';
import type { ClientMessage } from '../../src/net/protocol.ts';
import type { RoomControl, RoomGameState, ShownRoom } from '../../src/net/roomChanges.ts';
import type { GenerateRoom } from '../../src/server/roomGame.ts';
import type { RoomGames } from '../../src/server/roomGames.ts';
import { createRoomGames } from '../../src/server/roomGames.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import { carveRoom } from '../../src/sim/dungeon.ts';

const CELL = 2;
const body = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, height: 2 };
const look = { color: 0xffffff, light: { color: 0xffffff, intensity: 1, range: 1 } };
/** Fixed content, so that the live game can change without these tests. */
const content: Content = {
    room: { width: 40, height: 40, actors: [{ kind: 'rat', position: { x: 9, y: 9 } }] },
    actors: {
        rat: { ...body, team: 'monsters', skills: [], look, wakeDistance: 50 },
    },
    classes: {
        mage: {
            name: 'Mage',
            team: 'players',
            skills: [],
            bodies: ['small'],
            look,
            respawnTime: 3,
        },
        monk: {
            name: 'Monk',
            team: 'players',
            skills: [],
            bodies: ['small'],
            look,
            respawnTime: 3,
        },
    },
    bodies: { small: { ...body, slots: [], size: { width: 1, height: 1 }, name: 'Small' } },
    skills: {},
    tilesets: { cave: {} },
} as unknown as Content;

const generate: GenerateRoom = (_rng, _place, { plan, at, space }) => {
    const carved = carveRoom(plan, at, { cell: CELL, space });
    if (!carved) return undefined;
    const { dungeon, rooms } = carved;
    return {
        ...{ dungeon, props: [], entities: [] },
        monsters: rooms.flatMap(({ groups }) =>
            groups.map((position) => ({ kind: 'rat', position: { ...position }, buffs: [] })),
        ),
    } as unknown as ReturnType<GenerateRoom>;
};

const hall = ['#++#######', '#........#', '#...1....#', '#.2....3.#', '##########'];
const shown: ShownRoom = {
    ...{ place: 'cave', plan: { turns: 'any', plan: hall }, at: { column: 4, row: 4 } },
    ...{ class: 'mage', level: 1, riftLevel: 1 },
};

/** The other end of a connection to the server. */
function connect(join: (connection: Connection, params: URLSearchParams) => void, id: string) {
    let hear: (data: Message) => void = () => {};
    const closing: (() => void)[] = [];
    const heard: string[] = [];
    let isClosed = false;
    const close = () => {
        if (isClosed) return;
        isClosed = true;
        for (const handle of closing) handle();
    };
    join(
        {
            send: (data) => void (typeof data === 'string' && heard.push(data)),
            close,
            onMessage: (handler) => (hear = handler),
            onClose: (handler) => void closing.push(handler),
        },
        new URLSearchParams({ room: id }),
    );
    return {
        close,
        heard,
        say: (message: RoomControl | ClientMessage) => hear(JSON.stringify(message)),
        get isClosed() {
            return isClosed;
        },
    };
}

let games: RoomGames;
beforeEach(() => {
    vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'performance', 'Date'],
    });
    games = createRoomGames(content, generate);
});
afterEach(() => vi.useRealTimers());

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

async function open(id = 'page', first = shown) {
    const page = connect((...from) => games.control(...from), id);
    page.say({ type: 'show', shown: first });
    const frame = connect((...from) => games.play(...from), id);
    frame.say({
        type: 'create',
        character: { name: 'Wren', class: 'mage', body: 'small', gender: 'nonbinary' },
    });
    await wait(200);
    const getWorld = () => {
        const world = games.get(id)?.world;
        if (!world) throw new Error('No game');
        return world;
    };
    return {
        ...{ page, frame, getWorld },
        getPlayer: () => {
            const player = getWorld().actors.find(({ kind }) => kind !== 'rat');
            if (!player) throw new Error('No player');
            return player;
        },
        listRats: () => getWorld().actors.filter(({ kind }) => kind === 'rat'),
        getState: () => JSON.parse(page.heard.at(-1) ?? 'null') as RoomGameState | null,
    };
}

it('is only the room, with its monsters asleep and the player at the door', async () => {
    const { getWorld, getPlayer, listRats } = await open();
    expect(listRats()).toHaveLength(3);
    expect(listRats().every(({ asleep }) => asleep)).toBe(true);
    const { rift } = getWorld();
    expect(rift?.dungeon.rows.join('').match(/\./g)).toHaveLength(24);
    const { entrance } = rift?.dungeon ?? {};
    expect(entrance).toBeDefined();
    if (entrance) expect(getPlayer().position.x).toBeCloseTo(entrance.x, 0);
});

it('follows the drawing, and leaves whoever walks there where they are if they can stand there', async () => {
    const { page, getPlayer, getWorld, listRats } = await open();
    const player = getPlayer();
    const { entrance } = getWorld().rift?.dungeon ?? { entrance: { x: 0, y: 0 } };
    // Seven cells to the right of the first one, where the room ends.
    player.position = { x: entrance.x + 6 * CELL, y: entrance.y };
    const wider = hall.map((line, row) => line.slice(0, -1) + (row % 4 === 0 ? '##' : '.#'));
    const place = { ...player.position };
    page.say({ type: 'show', shown: { ...shown, plan: { turns: 'any', plan: wider } } });
    await wait(100);
    expect(getWorld().rift?.dungeon.rows.join('').match(/\./g)).toHaveLength(27);
    expect(getPlayer().position).toEqual(place);
    expect(listRats()).toHaveLength(3);
    // Drawn over, where they stood is a wall now.
    const narrow = hall.map((line) => `${line.slice(0, 5)}#`);
    page.say({ type: 'show', shown: { ...shown, plan: { turns: 'any', plan: narrow } } });
    await wait(100);
    expect(getPlayer().position.x).toBeLessThan(place.x - CELL);
});

it('stays as it is while nobody could stand in the drawing', async () => {
    const { page, getWorld } = await open();
    const { rift } = getWorld();
    page.say({ type: 'show', shown: { ...shown, plan: { turns: 'any', plan: [] } } });
    await wait(100);
    expect(getWorld().rift?.dungeon).toEqual(rift?.dungeon);
});

it('wakes everyone, puts them to sleep again, and says so', async () => {
    const { page, listRats, getState } = await open();
    page.say({ type: 'wake' });
    await wait(100);
    expect(listRats().some(({ asleep }) => asleep)).toBe(false);
    expect(getState()).toMatchObject({ areAwake: true });
    page.say({ type: 'sleep' });
    await wait(100);
    expect(listRats().every(({ asleep }) => asleep)).toBe(true);
    expect(getState()).toMatchObject({ areAwake: false });
});

/** The middle of a cell of the hall, on the drawing area. */
const inHall = (column: number, row: number) => ({
    x: shown.at.column + column + 0.5,
    y: shown.at.row + row + 0.5,
});

it('puts the player where the page says, and leaves everything else as it is', async () => {
    const { page, getPlayer, listRats } = await open();
    page.say({ type: 'wake' });
    await wait(100);
    const [rat] = listRats();
    if (rat) rat.health = 3;
    const health = (getPlayer().health = 7);
    const from = { ...getPlayer().position };
    const ids = listRats().map(({ id }) => id);
    page.say({ type: 'teleport', position: inHall(3, 1) });
    const first = { ...getPlayer().position };
    page.say({ type: 'teleport', position: inHall(6, 2) });
    const { position } = getPlayer();
    expect(first).not.toEqual(from);
    expect(position.x - first.x).toBeCloseTo(3 * CELL);
    expect(position.y - first.y).toBeCloseTo(CELL);
    await wait(100);
    expect(getPlayer().health).toBe(health);
    expect(listRats().map(({ id }) => id)).toEqual(ids);
    expect(listRats()[0]?.health).toBe(3);
    expect(listRats().some(({ asleep }) => asleep)).toBe(false);
});

it('tells the page where the player is on the drawing, and which way they look', async () => {
    const { page, getPlayer, getState } = await open();
    page.say({ type: 'teleport', position: inHall(6, 1) });
    getPlayer().facing = 1;
    await wait(200);
    expect(getState()?.character).toEqual({ ...inHall(6, 1), facing: 1 });
    // Nothing more while nothing changes.
    const said = page.heard.length;
    await wait(1000);
    expect(page.heard).toHaveLength(said);
});

it('puts nobody in a wall, on a pillar or beyond the room', async () => {
    const pillar = hall.map((line, row) => (row === 2 ? '#..o.1...#' : line));
    const plan = { turns: 'any', plan: pillar } as const;
    const { page, getPlayer } = await open('page', { ...shown, plan });
    page.say({ type: 'teleport', position: inHall(6, 1) });
    const place = { ...getPlayer().position };
    for (const nowhere of [inHall(6, 0), inHall(3, 2), { x: 0.5, y: 0.5 }, { x: -900, y: 9e9 }]) {
        page.say({ type: 'teleport', position: nowhere });
        expect(getPlayer().position).toEqual(place);
    }
    expect(page.isClosed).toBe(false);
    page.say({ type: 'teleport', position: { x: 1 } } as unknown as RoomControl);
    expect(page.isClosed).toBe(true);
});

it('goes by the room as it was just drawn', async () => {
    const { page, getPlayer } = await open();
    const wider = hall.map((line, row) => line.slice(0, -1) + (row % 4 === 0 ? '##' : '.#'));
    const before = getPlayer().position.x;
    page.say({ type: 'show', shown: { ...shown, plan: { turns: 'any', plan: wider } } });
    page.say({ type: 'teleport', position: inHall(9, 1) });
    expect(getPlayer().position.x).toBeGreaterThan(before + 6 * CELL);
});

it('brings the dead back where they are put, as walking from the entrance does', async () => {
    const { page, getPlayer } = await open();
    getPlayer().health = 0;
    await wait(100);
    page.say({ type: 'teleport', position: inHall(6, 1) });
    const place = { ...getPlayer().position };
    await wait(100);
    expect(getPlayer().health).toBe(10);
    expect(getPlayer().position).toEqual(place);
});

it('starts again after a death', async () => {
    const { page, getPlayer, listRats, getState } = await open();
    page.say({ type: 'wake' });
    await wait(100);
    getPlayer().health = 0;
    await wait(15_000);
    expect(getPlayer().health).toBeGreaterThan(0);
    expect(listRats()).toHaveLength(3);
    expect(getState()).toMatchObject({ areAwake: false });
});

it('changes the class of whoever walks there', async () => {
    const { page, getPlayer } = await open();
    page.say({ type: 'show', shown: { ...shown, class: 'monk' } });
    await wait(200);
    expect(getPlayer().kind).toBe('monk');
});

it('is a world for one page, which is gone with it', async () => {
    const other = createGame(content, 'mage', () => 1);
    const before = JSON.stringify(other.world);
    const [one, two] = [await open('one'), await open('two')];
    two.page.say({ type: 'wake' });
    await wait(100);
    expect(one.listRats().every(({ asleep }) => asleep)).toBe(true);
    expect(JSON.stringify(other.world)).toBe(before);
    one.page.close();
    expect(one.frame.isClosed).toBe(true);
    expect(games.listIds()).toEqual(['two']);
    // The frame asks again, until the page has its game again.
    expect(connect((...from) => games.play(...from), 'one').isClosed).toBe(true);
    two.page.close();
});
