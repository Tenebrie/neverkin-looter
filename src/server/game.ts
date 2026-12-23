import { setImmediate } from 'node:timers/promises';
import type { Connection, Message } from '../net/connection.ts';
import type { ServerMessage } from '../net/protocol.ts';
import { MAX_PLAYERS, parseClientMessage, SNAPSHOT_TICKS } from '../net/protocol.ts';
import type { TimedEvent } from '../net/snapshot.ts';
import { createSnapshotEncoder } from '../net/snapshot.ts';
import type { Content } from '../sim/content.ts';
import { createAttempt } from '../sim/attempt.ts';
import { getActorDef, listPlayerKinds } from '../sim/content.ts';
import { TICK_RATE } from '../sim/config.ts';
import type { Absence } from '../sim/absence.ts';
import type { SavedCharacter } from '../sim/savedGame.ts';
import type { Rift } from '../sim/rift.ts';
import { getOpenRiftLevel, getRiftStatus } from '../sim/rift.ts';
import type { Host, Simulation } from '../sim/simulation.ts';
import { createSimulation } from '../sim/simulation.ts';
import { worldCommands } from '../terminal/allWorldCommands.ts';
import { CommandError } from '../terminal/commandError.ts';
import { runLine } from '../terminal/runCommand.ts';
import type { BuildSwitch, SavedGames } from '../terminal/worldContext.ts';
import { createErrorLog } from './errorLog.ts';
import { createGameRecord } from './gameRecord.ts';
import type { SaveFile } from './saveFile.ts';
import type { Actor, ActorInput, Vec2, World } from '../sim/world.ts';
import { createWorld, populateRoom, spawnActor } from '../sim/world.ts';

function createDefaultHost(): Host {
    const logError = createErrorLog();
    return {
        settle: () => setImmediate(),
        onError: (error) => logError('Something in the game failed:', error),
        // Client and server run the same code, so until we see real numbers, treat these as bugs.
        onDisagreement: ({ tick, actor, distance }) =>
            console.warn(
                `Tick ${tick}: player ${actor} claims to be ${distance.toFixed(2)} units away`,
            ),
    };
}

/** Beyond this many waiting inputs, catch up at once rather than lag further behind. */
const MAX_BACKLOG = 8;
/** How many inputs to keep when dropping those that there is no time for. */
const KEPT_BACKLOG = 2;
/** How many ticks to watch the backlog before deciding that part of it isn't needed. */
const BACKLOG_WINDOW = 30;
/** Further inputs are dropped. Only a client that runs too fast gets this far. */
const MAX_INBOX = 5 * TICK_RATE;
/** How much time a player may save up by falling behind, in ticks. */
const MAX_UNUSED = 5 * TICK_RATE;
/** Two computers' clocks never run at exactly the same speed. */
const CLOCK_TOLERANCE = 0.005;
/** How often to save, in ticks, if something worth saving has changed. */
const SAVE_TICKS = 2 * TICK_RATE;

export interface Game {
    readonly world: World;
    /**
     * Whoever comes back with the same `key` goes on where they left. Windows of the same browser have
     * the same key, and each is a player of its own: the first gets the first character, and so on.
     * One that has had a character before asks for it by the number of its `window`. A new connection
     * of the same `page` takes the place of the last one, which may be lost without anyone knowing.
     */
    join(connection: Connection, key?: string, from?: { window?: number; page?: string }): void;
    /**
     * Call at the simulation rate, also while paused. Wait for it before calling again.
     * `stillDue` is how many more ticks the server is late with, and is about to make up for.
     */
    tick(stillDue?: number): Promise<void>;
    /** Call when time passes that will never be simulated, because the server is overloaded. */
    skip(ticks: number): void;
    /** Tells everyone to load the page again once this server is gone. */
    announceRestart(): void;
    /** Saves at once, such as before the server stops. Does nothing without a file. */
    save(): void;
}

/** Lets players change the world with commands. For development only. */
export interface TerminalAccess {
    /** Lets them switch to another commit. */
    builds?: BuildSwitch;
}

/** A command that someone used. */
export interface UsedCommand {
    tick: number;
    player: number;
    line: string;
}

/** Receives measurements. */
export interface Monitor {
    record(name: string, value: number): void;
    /** What a client measured itself. */
    report(player: number, stats: Record<string, unknown>): void;
    /**
     * Keeps a problem that a player reported, and returns the name it is kept under, or undefined if
     * it couldn't be kept. Must copy what it keeps at once, as the world goes on changing. Without
     * this, reports are not kept.
     */
    saveReport?(report: IssueReport): string | undefined;
}

/** A problem that a player reported, with what is needed to reproduce it. */
export interface IssueReport {
    note: string;
    /** A JPEG data URL of what the player saw. */
    image: string;
    /** What the client said about itself, such as its renderer and recent errors. */
    client: Record<string, unknown>;
    /** What the interface showed, such as open panels and the text of tooltips. */
    ui?: Record<string, unknown>;
    /** The kind is missing if the player has no actor, which shouldn't happen. */
    player: { id: number; kind: string | undefined };
    tick: number;
    /** What happened in the last `REPORTED_SECONDS`, oldest first. */
    events: readonly TimedEvent[];
    /** The commands used since the world began, if any, which explain what looks impossible. */
    commands?: readonly UsedCommand[];
    world: World;
}

const silent: Monitor = { record() {}, report() {} };

/**
 * Players only hear about actors this close to them, which is a little more than they can see. They
 * hear about each other at any distance.
 */
const VIEW_DISTANCE = 32;

/** How many players who left are remembered. */
const MAX_ABSENT = 32;

/** Attacks not judged after this many ticks are counted as unanswered. */
const UNANSWERED_TICKS = 30;

/** How far back a report tells what happened. */
const REPORTED_SECONDS = 5;

/** How many of the last commands are remembered for reports. */
const MAX_COMMANDS = 1000;

interface Player {
    id: number;
    /** Of the character, so with the number of the window. */
    key: string | undefined;
    /** The key of its browser, and the id of its page. */
    browser: string | undefined;
    page: string | undefined;
    /** The number of its window. */
    window: number;
    /**
     * Those who have the numbers that it would rather have had, and may be gone without a word. Until
     * each has given a sign, its own number isn't sure.
     */
    doubted: Set<Player>;
    connection: Connection;
    encodeSnapshot: ReturnType<typeof createSnapshotEncoder>;
    /** Inputs received but not yet used. */
    inbox: { seq: number; input: ActorInput }[];
    /** The last input used. */
    ack: number;
    /** Ticks that have passed for the server but not for this player, who can never be ahead. */
    unused: number;
    inMenu: boolean;
    /** How many of the events that wait to be sent happened before they joined. */
    missed: number;
    /** As last sent. */
    rift: Rift | null;
    /** As last sent, or 1, which clients start from. */
    openRiftLevel: number;
    /** The smallest backlog during the current window, and how many ticks of it remain. */
    lowestBacklog: number;
    windowLeft: number;
    /** Waiting inputs that turned out not to be needed, to be worked off. */
    excess: number;
}

/**
 * Normally one input per tick, so players move evenly even if their inputs arrive in clumps. Late
 * inputs leave a backlog that absorbs the next delay. If it never runs low, it is worked off. But a
 * player never gets more ticks than have passed on the server. What is left beyond that, such as after
 * a long outage, is dropped. It would otherwise wait forever, and delay everything that follows.
 */
function takeInputs(player: Player, stillDue: number): ActorInput[] {
    let count = Math.max(1, player.inbox.length - MAX_BACKLOG);
    if (player.excess > 0) {
        player.excess--;
        count++;
    }
    const isEven = player.unused < 1;
    player.unused = Math.min(MAX_UNUSED, player.unused + 1 + (isEven ? CLOCK_TOLERANCE : 0));
    const taken = player.inbox.splice(0, Math.min(count, Math.floor(player.unused)));
    player.unused -= taken.length;
    player.ack = taken.at(-1)?.seq ?? player.ack;
    // Those that arrived while the server was late still get their ticks.
    const surplus = player.inbox.length - stillDue;
    if (player.unused < 1 && surplus > MAX_BACKLOG) player.inbox.splice(0, surplus - KEPT_BACKLOG);

    player.lowestBacklog = Math.min(player.lowestBacklog, player.inbox.length);
    if (--player.windowLeft <= 0) {
        player.excess = player.lowestBacklog;
        player.lowestBacklog = Infinity;
        player.windowLeft = BACKLOG_WINDOW;
    }
    return taken.map(({ input }) => input);
}

/**
 * The authoritative game. Knows nothing about sockets or clocks.
 *
 * With a `saved` world, the game starts from a copy of it instead of a new world, and again each time
 * everyone has left, so that what happened there can be tried again. Its players are taken out of it,
 * and those who join take them over in their order in `world.actors`.
 *
 * Without `terminal`, commands are refused.
 *
 * With a `file`, the game goes on from what it holds, and saves there. Without, it lasts as long as
 * the server.
 */
export function createGame(
    content: Content,
    playerKind: string,
    newSeed: () => number = Date.now,
    givenHost: Partial<Host> = {},
    monitor: Monitor = silent,
    saved?: World,
    terminal?: TerminalAccess,
    file?: SaveFile,
): Game {
    const host: Host = { ...createDefaultHost(), ...givenHost };
    const players = new Set<Player>();
    /** The players of the saved world, for those who join to take over. */
    let unclaimed: Absence[] = [];
    /** What is saved, if anything is. */
    let record = file && createGameRecord(content, file.found);
    /** Ids in a world that takes the place of another go on from `firstId`. */
    const newSimulation = (firstId = 1): Simulation => {
        const world = saved ? structuredClone(saved) : createWorld(newSeed());
        world.nextId = Math.max(world.nextId, firstId);
        if (!saved) {
            populateRoom(world, content);
            // Open from the start, which then belongs to the world.
            const open = getOpenRiftLevel(content, world);
            if (open > 1) world.openRiftLevel = open;
        }
        // Saved before some kinds of entity were taken out of the game.
        world.plainEntities = world.plainEntities.filter(({ kind }) => content.entities?.[kind]);
        const created = createSimulation(content, world, {
            ...host,
            onDisagreement(disagreement) {
                monitor.record(`disagreement.${disagreement.actor}`, disagreement.distance);
                host.onDisagreement(disagreement);
            },
        });
        if (saved) created.interventions.bringAshore();
        const saves = world.actors.filter(
            (actor) => getActorDef(content, actor).team === 'players',
        );
        unclaimed = saves.flatMap(({ id }) => created.removeActor(id) ?? []);
        const before = record?.getWorld();
        if (before) record?.keepDrops(created.restoreWorld(before));
        return created;
    };
    let simulation = newSimulation();
    let events: TimedEvent[] = [];
    /** The last `REPORTED_SECONDS` of `events`, for reports. */
    let recentEvents: TimedEvent[] = [];
    let usedCommands: UsedCommand[] = [];
    /** Set when players must hear something right away, even if the game is paused. */
    let changed = false;
    let ticking = false;
    const postponed: (() => void)[] = [];

    const attempt = createAttempt(host.onError);
    /** Messages can arrive while a tick waits for abilities, but the world may not change then. */
    const betweenTicks = (change: () => void) => {
        if (ticking) postponed.push(change);
        else attempt(change);
    };

    /** When each attack that a player still has to judge landed. */
    const asked = new Map<number, number>();

    const send = (player: Player, data: Message) => {
        monitor.record(`sentBytes.${player.id}`, data.length);
        player.connection.send(data);
    };

    const sendJson = (player: Player, message: ServerMessage) =>
        send(player, JSON.stringify(message));

    const receiveInput = (player: Player, input: ActorInput, seq: number) => {
        if (player.inbox.length >= MAX_INBOX) return;
        player.inbox.push({ seq, input });
        for (const { hitId } of input.verdicts ?? []) {
            const landedAt = asked.get(hitId);
            if (landedAt === undefined) continue;
            monitor.record(`verdictTicks.${player.id}`, simulation.world.tick - landedAt);
            asked.delete(hitId);
        }
    };

    /** Players who left, by key. */
    const absent = new Map<string, Absence>();

    /** The saved character of someone, if the game has their class. */
    const findCharacter = (key: string | undefined): SavedCharacter | undefined =>
        key === undefined ? undefined : record?.findCharacter(key);
    const restore = (actor: Actor, key: string | undefined, character: SavedCharacter) => {
        const unknown = simulation.restore(actor, character);
        if (key !== undefined) record?.keepItems(key, unknown);
    };

    /** Brings what is to be saved up to date, in memory. */
    const keepRecord = () => {
        if (!record) return;
        const { world } = simulation;
        for (const { id, key } of players) {
            const actor = world.actors.find((other) => other.id === id);
            if (actor && key !== undefined) record.recordPlayer(key, actor);
        }
        record.recordWorld(world);
    };
    const tellProblem = (player: Player) =>
        sendJson(player, { type: 'saveProblem', text: toldProblem ?? null });
    /** Why nothing is saved, as the players know it. */
    let toldProblem = file?.problem;
    let ticksUntilSave = SAVE_TICKS;
    const saveGame = () => {
        if (!file || !record) return;
        ticksUntilSave = SAVE_TICKS;
        try {
            keepRecord();
            file.write(record.toData());
        } catch (error) {
            // The game goes on, and what was last saved stays as it is.
            console.error('Could not record the game:', error);
        }
        if (file.problem === toldProblem) return;
        toldProblem = file.problem;
        for (const player of players) tellProblem(player);
    };
    /** What `save` and `load` need, or why there is nothing to save to. */
    const getSaved = () => {
        if (!file || !record)
            throw new CommandError('Nothing is saved here: this server has no file to save to');
        keepRecord();
        return { file, record };
    };

    /** Forgets what belonged to the world before, once there is another one. */
    const startOver = (firstId?: number) => {
        simulation = newSimulation(firstId);
        events = [];
        for (const player of players) player.missed = 0;
        recentEvents = [];
        usedCommands = [];
        asked.clear();
        absent.clear();
    };

    /**
     * Starts a new world around those who are here. They keep their ids, and time goes on from where it
     * was, so that for their clients it is the same game, in which everything changed at once.
     */
    const replaceWorld = () => {
        const { tick, nextId, actors } = simulation.world;
        startOver(nextId);
        const { world } = simulation;
        const here = new Set([...players].map(({ id }) => id));
        world.tick = Math.max(world.tick, tick);
        // Everyone goes on as whoever they were, so that nobody else gets their id.
        const own = new Map(
            unclaimed.filter(({ id }) => here.has(id)).map((absence) => [absence.id, absence]),
        );
        unclaimed = unclaimed.filter(({ id }) => !own.has(id));
        for (const [index, { id, key }] of [...players].entries()) {
            const absence = own.get(id) ?? unclaimed.shift();
            const character = findCharacter(key);
            const kind =
                absence?.kept.kind ??
                character?.class ??
                actors.find((actor) => actor.id === id)?.kind;
            const start = { x: index * 1.5, y: 0 };
            const { name, body, gender } = absence?.kept ?? character ?? {};
            const traits = { id, name, body, gender };
            const actor = spawnActor(world, content, kind ?? playerKind, start, traits);
            if (absence) simulation.resume(actor, absence);
            else if (character) restore(actor, key, character);
            simulation.addJudge(id);
        }
        changed = true;
    };

    /** The same, from nothing. What there was is kept as a copy, whose name it returns. */
    const reset = (): string | undefined => {
        let copy: string | undefined;
        // One that is left alone loses nothing.
        if (file && record && !file.isBlocked) {
            keepRecord();
            copy = file.keepBefore('reset', record.toData());
        }
        record = file && createGameRecord(content);
        replaceWorld();
        saveGame();
        for (const player of players) offerSaves(player);
        return copy;
    };

    const savedGames: SavedGames = {
        getNames: () => file?.getNames() ?? [],
        save(name, { replace }) {
            const { file: to, record: from } = getSaved();
            to.keep(name, from.toData(), { replace });
            for (const player of players) offerSaves(player);
        },
        load(name) {
            const { file: from, record: replaced } = getSaved();
            const data = from.open(name);
            const copy = from.keepBefore('load', replaced.toData());
            const aside = from.release();
            record = createGameRecord(content, data);
            replaceWorld();
            saveGame();
            for (const player of players) offerSaves(player);
            return { copy, ...(aside !== undefined && { aside }) };
        },
    };

    /** Runs a line from the terminal, between two ticks, and answers whoever sent it. */
    const runCommand = (player: Player, id: number, line: string, aim: Vec2) => {
        const answer = (lines: readonly string[], end: { failed?: true; done?: true }) => {
            if (players.has(player)) sendJson(player, { type: 'answer', id, lines, ...end });
        };
        const fail = (error: unknown) => {
            if (!(error instanceof CommandError)) console.error('A command failed:', error);
            answer([error instanceof Error ? error.message : String(error)], {
                failed: true,
                done: true,
            });
        };
        try {
            if (!terminal) throw new CommandError('Commands are for development only');
            const { world } = simulation;
            const actor = world.actors.find((other) => other.id === player.id);
            if (!actor) throw new CommandError('You have no character');
            const { builds } = terminal;
            const pointed = { x: actor.position.x + aim.x, y: actor.position.y + aim.y };
            const said = runLine(
                line,
                worldCommands,
                {
                    ...{ content, world, player: actor, aim: pointed, simulation, reset, builds },
                    savedGames,
                    say: (text) => answer([text], {}),
                },
                { content, ...(builds && { builds: [] }), saves: savedGames.getNames() },
            );
            usedCommands.push({ tick: world.tick, player: player.id, line });
            if (usedCommands.length > MAX_COMMANDS) usedCommands.shift();
            changed = true;
            if (said instanceof Promise)
                said.then((lines) => answer(lines, { done: true })).catch(fail);
            else answer(said, { done: true });
        } catch (error) {
            fail(error);
        }
    };

    /** Tells a client what `load` can go back to. */
    const offerSaves = (player: Player) => {
        if (terminal && file) sendJson(player, { type: 'terminal', saves: file.getNames() });
    };

    /** Tells a client that it can use the terminal. */
    const offerTerminal = (player: Player) => {
        if (!terminal) return;
        sendJson(player, { type: 'terminal' });
        offerSaves(player);
        terminal.builds
            ?.getNames()
            .then((builds) => {
                if (players.has(player)) sendJson(player, { type: 'terminal', builds });
            })
            .catch((error: unknown) => console.warn('Could not list what to play:', error));
    };

    /** The key of the character for a window: the one it asks for, or else the first that is free. */
    const findKey = (browser: string, window?: number) => {
        const holderOf = new Map([...players].map((player) => [player.key, player]));
        const keyOf = (number: number) => (number === 1 ? browser : `${browser}.${number}`);
        const all = Array.from({ length: MAX_PLAYERS }, (_, index) => index + 1);
        const wanted = [...new Set(window === undefined ? all : [window, ...all])];
        const at = wanted.findIndex((number) => !holderOf.has(keyOf(number)));
        const number = wanted[at] ?? 1;
        const doubted = wanted.slice(0, at).flatMap((other) => holderOf.get(keyOf(other)) ?? []);
        return { key: keyOf(number), window: number, doubted };
    };

    const tellWindow = (player: Player) => {
        if (player.key === undefined || player.doubted.size > 0) return;
        sendJson(player, { type: 'window', number: player.window });
    };
    /** Call at any sign that a player is still there. */
    const hear = (from: Player) => {
        for (const player of players) if (player.doubted.delete(from)) tellWindow(player);
    };

    /** Takes a player out of the game, and remembers them. */
    const leave = (player: Player) => {
        // Someone else may have taken their place already.
        if (!players.delete(player)) return;
        const absence = simulation.removeActor(player.id);
        if (player.key !== undefined && absence) {
            remember(player.key, absence);
            record?.recordPlayer(player.key, absence.kept);
        }
        saveGame();
        changed = true;
    };

    const enter = (
        connection: Connection,
        browser?: string,
        { window: wantedWindow, page }: { window?: number; page?: string } = {},
    ): Player | undefined => {
        const last =
            page !== undefined &&
            [...players].find((player) => player.page === page && player.browser === browser);
        if (last) {
            // Its page is still there, so others can be sure of their own numbers.
            hear(last);
            // Without this, two pages with the same id would take the character from each other forever.
            sendJson(last, { type: 'replaced' });
            leave(last);
            last.connection.close();
        }
        if (players.size >= MAX_PLAYERS) {
            connection.close();
            return undefined;
        }
        // Start over, unless someone who left can still come back to this world. A saved world is
        // there to be tried again, so it always starts over.
        if (players.size === 0 && (absent.size === 0 || saved)) startOver();
        const { key, window, doubted } =
            browser === undefined
                ? { key: undefined, window: 1, doubted: [] }
                : findKey(browser, last ? last.window : wantedWindow);
        const start = { x: players.size * 1.5, y: 0 };
        const returning = key === undefined ? undefined : absent.get(key);
        const absence = returning ?? unclaimed.shift();
        const character = absence ? undefined : findCharacter(key);
        const kind = absence?.kept.kind ?? character?.class ?? playerKind;
        // Whoever comes back is the same as before to the world, such as for what dropped for them.
        const { name, body, gender } = absence?.kept ?? character ?? {};
        const actor = spawnActor(simulation.world, content, kind, start, {
            ...{ name, body, gender },
            ...(absence && { id: absence.id }),
        });
        const { id } = actor;
        if (key !== undefined) absent.delete(key);
        if (absence) simulation.resume(actor, absence);
        else if (character) restore(actor, key, character);
        simulation.addJudge(id);
        const player: Player = {
            id,
            key,
            ...{
                browser,
                page,
                window,
                doubted: new Set([...doubted, ...(last ? last.doubted : [])]),
            },
            connection,
            encodeSnapshot: createSnapshotEncoder(content, id),
            inbox: [],
            ack: 0,
            unused: 0,
            inMenu: false,
            missed: events.length,
            rift: null,
            openRiftLevel: 1,
            lowestBacklog: Infinity,
            windowLeft: BACKLOG_WINDOW,
            excess: 0,
        };
        players.add(player);
        changed = true;
        sendJson(player, {
            ...{ type: 'welcome', playerId: id },
            ...((returning ?? character) && { isBack: true }),
        });
        tellWindow(player);
        if (toldProblem !== undefined) tellProblem(player);
        offerTerminal(player);
        return player;
    };

    const remember = (key: string, absence: Absence) => {
        absent.set(key, absence);
        const [oldest] = absent.keys();
        if (absent.size > MAX_ABSENT && oldest !== undefined) absent.delete(oldest);
    };

    const advance = async (stillDue: number) => {
        // Also true for an empty server, which then costs nothing.
        const paused = [...players].every(({ inMenu }) => inMenu);
        const { world } = simulation;
        if (!paused) {
            for (const { id, inbox } of players) {
                monitor.record(`backlog.${id}`, inbox.length);
                if (inbox.length === 0) monitor.record(`starved.${id}`, 1);
            }
            monitor.record('actors', world.actors.length);
            const inputs = new Map(
                [...players].map((player) => [player.id, takeInputs(player, stillDue)]),
            );
            for (const event of await simulation.step(inputs)) {
                events.push({ tick: world.tick, event });
                recentEvents.push({ tick: world.tick, event });
                if (event.type === 'incoming') asked.set(event.hitId, world.tick);
            }
            const since = world.tick - REPORTED_SECONDS * TICK_RATE;
            const kept = recentEvents.findIndex(({ tick }) => tick > since);
            recentEvents.splice(0, kept === -1 ? recentEvents.length : kept);
            for (const [hitId, landedAt] of asked) {
                if (world.tick - landedAt <= UNANSWERED_TICKS) continue;
                monitor.record('unanswered', 1);
                asked.delete(hitId);
            }
        }

        if (!changed && (paused || world.tick % SNAPSHOT_TICKS !== 0)) return;
        changed = false;
        const { tick, rift, plainEntities, drops, ties } = world;
        const openRiftLevel = getOpenRiftLevel(content, world);
        const playerIds = new Set([...players].map(({ id }) => id));
        for (const player of players) {
            if (player.rift !== rift) {
                const isKnown = rift !== null && player.rift?.dungeon === rift.dungeon;
                player.rift = rift;
                sendJson(
                    player,
                    isKnown
                        ? { type: 'riftStatus', status: getRiftStatus(rift) }
                        : { type: 'rift', rift },
                );
            }
            if (player.openRiftLevel !== openRiftLevel) {
                player.openRiftLevel = openRiftLevel;
                sendJson(player, { type: 'openRiftLevel', level: openRiftLevel });
            }
            const own = world.actors.find(({ id }) => id === player.id);
            const actors = world.actors.filter(
                ({ id, position }) =>
                    own &&
                    (playerIds.has(id) ||
                        Math.hypot(position.x - own.position.x, position.y - own.position.y) <=
                            VIEW_DISTANCE),
            );
            // Only the target has to judge an incoming attack.
            const relevant = events.filter(
                ({ event }, index) =>
                    index >= player.missed &&
                    (event.type !== 'incoming' || event.target === player.id),
            );
            player.missed = 0;
            send(
                player,
                player.encodeSnapshot({
                    tick,
                    paused,
                    ack: player.ack,
                    actors,
                    plainEntities,
                    drops,
                    ...(ties && { ties }),
                    events: relevant,
                }),
            );
        }
        events = [];
    };

    return {
        get world() {
            return simulation.world;
        },

        join(connection, key, from) {
            let player: Player | undefined;
            let closed = false;
            connection.onMessage((data) => {
                const message = parseClientMessage(data);
                if (!player || !players.has(player)) return;
                hear(player);
                if (!message) return;
                if (message.type === 'input') {
                    receiveInput(player, message.input, message.seq);
                } else if (message.type === 'menu') {
                    player.inMenu = message.open;
                    changed = true;
                } else if (message.type === 'class') {
                    const { id } = player;
                    const { kind } = message;
                    if (!listPlayerKinds(content).includes(kind)) return;
                    betweenTicks(() => {
                        simulation.changeKind(id, kind);
                        changed = true;
                    });
                } else if (message.type === 'command') {
                    const sender = player;
                    const { id, line, aim } = message;
                    betweenTicks(() => runCommand(sender, id, line, aim));
                } else if (message.type === 'ping') {
                    sendJson(player, { type: 'pong', at: message.at });
                } else if (message.type === 'report') {
                    const reporter = player;
                    const { note, image, client, ui } = message;
                    // As the world was after a whole tick.
                    betweenTicks(() => {
                        const { world } = simulation;
                        const { id } = reporter;
                        const kind = world.actors.find((actor) => actor.id === id)?.kind;
                        const name = monitor.saveReport?.({
                            ...{ note, image, client, ...(ui && { ui }), player: { id, kind } },
                            ...{ tick: world.tick, events: recentEvents, world },
                            ...(usedCommands.length > 0 && { commands: usedCommands }),
                        });
                        sendJson(reporter, { type: 'reportSaved', name: name ?? null });
                    });
                } else {
                    monitor.report(player.id, message.stats);
                }
            });
            connection.onAlive?.(() => {
                if (player && players.has(player)) hear(player);
            });
            connection.onClose(() => {
                closed = true;
                betweenTicks(() => {
                    if (player) leave(player);
                });
            });
            betweenTicks(() => {
                if (!closed) player = enter(connection, key, from);
            });
        },

        announceRestart() {
            for (const player of players) sendJson(player, { type: 'restarting' });
        },

        save: saveGame,

        skip(ticks) {
            for (const player of players)
                player.unused = Math.min(MAX_UNUSED, player.unused + ticks);
        },

        async tick(stillDue = 0) {
            ticking = true;
            try {
                await advance(stillDue);
            } catch (error) {
                host.onError(error);
            } finally {
                ticking = false;
                for (const change of postponed.splice(0)) attempt(change);
                if (players.size > 0 && --ticksUntilSave <= 0) saveGame();
            }
        },
    };
}
