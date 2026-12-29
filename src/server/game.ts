import { applySkillChoice } from '../sim/skillChoice.ts';
import { randomUUID } from 'node:crypto';
import type { AnalyticsLog } from './analyticsLog.ts';
import { setImmediate } from 'node:timers/promises';
import type { Connection, Message } from '../net/connection.ts';
import type {
    ClientMessage,
    ListedCharacter,
    NewCharacter,
    Refusal,
    ServerMessage,
    SoundOpinion,
} from '../net/protocol.ts';
import {
    MAX_CHARACTERS,
    MAX_PLAYERS,
    parseClientMessage,
    SNAPSHOT_TICKS,
} from '../net/protocol.ts';
import type { TimedEvent } from '../net/snapshot.ts';
import { createSnapshotEncoder } from '../net/snapshot.ts';
import type { Content } from '../sim/content.ts';
import { createAttempt } from '../sim/attempt.ts';
import { isPlayer, listPlayerKinds } from '../sim/content.ts';
import { TICK_RATE } from '../sim/config.ts';
import type { Absence } from '../sim/absence.ts';
import { getLevel } from '../sim/levels.ts';
import type { SavedCharacter } from '../sim/savedGame.ts';
import { canHaveBody } from '../sim/savedGame.ts';
import type { Rift } from '../sim/rift.ts';
import { getCompletedRiftLevel, getRiftStatus } from '../sim/rift.ts';
import type { Host, Simulation } from '../sim/simulation.ts';
import { createSimulation } from '../sim/simulation.ts';
import { runGameLine, worldCommands } from '../terminal/allWorldCommands.ts';
import { CommandError } from '../terminal/commandError.ts';
import { runLine } from '../terminal/runCommand.ts';
import type {
    BuildSwitch,
    GameContext,
    SavedGames,
    WorldContext,
} from '../terminal/worldContext.ts';
import { createErrorLog } from './errorLog.ts';
import { createGameRecord } from './gameRecord.ts';
import type { SaveFile } from './saveFile.ts';
import type { SaveData } from './saveFormat.ts';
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
     * Whoever comes back with the same `key` finds their characters, chooses one, and goes on where it
     * was. Windows of the same browser have the same key, and each plays another character. A new
     * connection of the same `page` takes the place of the last one, which may be lost without anyone
     * knowing.
     *
     * In a game with a `playerKind`, nobody chooses: the first window gets the first character, and so
     * on. One that has had a character before asks for it by the number of its `window`.
     */
    join(connection: Connection, key?: string, from?: { window?: number; page?: string }): void;
    /**
     * Call at the simulation rate, also while paused. Wait for it before calling again.
     * `stillDue` is how many more ticks the server is late with, and is about to make up for.
     */
    tick(stillDue?: number): Promise<void>;
    /** Call when time passes that will never be simulated, because the server is overloaded. */
    skip(ticks: number): void;
    /** How many times as fast as usual to call `tick`. */
    readonly speed: number;
    /** Changes the world from outside of its rules, between two ticks, and shows it to everyone at once. */
    change(act: (simulation: Simulation) => void): void;
    /** Tells everyone to load the page again once this server is gone. */
    announceRestart(): void;
    /** Saves at once, such as before the server stops. Does nothing without a file. */
    save(): void;
}

/** Lets players change the world with commands. For development only. */
export interface TerminalAccess {
    /** What is played. Edits to its texts are forgotten once it is another one. */
    game?: string;
    /** Lets them switch to another commit. */
    builds?: BuildSwitch;
}

/** A command that someone used. */
export interface UsedCommand {
    tick: number;
    /** Missing if they were choosing a character. */
    player?: number;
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
    /** Keeps what a player thinks of a sound. Without this, votes are not kept. */
    saveSoundVote?(vote: SoundVote): void;
    /** Records how those play who want it. Without this, nobody can. */
    analytics?: AnalyticsLog;
}

/** What a player thinks of a sound, by the name of its file. */
export interface SoundVote extends SoundOpinion {
    /** Missing if it was given on the page of the sound library, where nobody plays. */
    player?: number;
    sound: string;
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
    /**
     * Missing if they were choosing a character. The kind is missing if the player has no actor, which
     * shouldn't happen.
     */
    player?: { id: number; kind: string | undefined };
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

/** How many may be choosing a character at once. */
const MAX_VISITORS = 16;

/** Attacks not judged after this many ticks are counted as unanswered. */
const UNANSWERED_TICKS = 30;

/** How far back a report tells what happened. */
const REPORTED_SECONDS = 5;

/** How many of the last commands are remembered for reports. */
const MAX_COMMANDS = 1000;

/** Someone who is choosing a character. */
interface Visitor {
    connection: Connection;
    /** The key of their browser, and the id of their page. */
    browser: string;
    page: string | undefined;
}

/** Which character someone plays, and who they are. */
interface Seat {
    /** Whose characters it is one of, as a key into what is saved. Nobody's, if missing. */
    owner: string | undefined;
    /** Its id among them. */
    character: string;
    /** The key of its browser, and the id of its page. */
    browser: string | undefined;
    page: string | undefined;
}

interface Player extends Seat {
    id: number;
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
    /** As last sent, or 0, which clients start from. */
    completedRiftLevel: number;
    /** The same. */
    riftsClosed: number;
    /** As last sent, if ever. */
    handling?: World['handling'];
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
 *
 * Players choose a character from their own, or create one. With a `playerKind`, they are in the game at
 * once instead, and are of that kind at first. That is for tests and scripts, and needed for a `saved`
 * world, which has its own players.
 */
export function createGame(
    content: Content,
    playerKind: string | undefined,
    newSeed: () => number = Date.now,
    givenHost: Partial<Host> = {},
    monitor: Monitor = silent,
    saved?: World,
    terminal?: TerminalAccess,
    file?: SaveFile,
): Game {
    const host: Host = { ...createDefaultHost(), ...givenHost };
    const players = new Set<Player>();
    /** Those who are connected and play nobody yet. */
    const visitors = new Set<Visitor>();
    /** The players of the saved world, for those who join to take over. */
    let unclaimed: Absence[] = [];
    const newRecord = (data?: SaveData) =>
        file || playerKind === undefined ? createGameRecord(content, data) : undefined;
    /** What is saved, and all the characters. Missing if neither is needed. */
    let record = newRecord(file?.found);
    /** Ids in a world that takes the place of another go on from `firstId`. */
    const newSimulation = (firstId = 1): Simulation => {
        const world = saved ? structuredClone(saved) : createWorld(newSeed());
        world.nextId = Math.max(world.nextId, firstId);
        if (!saved) {
            populateRoom(world, content);
            // Completed from the start, which then belongs to the world.
            const completed = getCompletedRiftLevel(content, world);
            if (completed > 0) world.completedRiftLevel = completed;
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
        const saves = world.actors.filter((actor) => isPlayer(content, actor));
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
    let speed = 1;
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

    /** Everyone there is, also those who are choosing a character. */
    const listEveryone = (): readonly (Player | Visitor)[] => [...players, ...visitors];
    /** Tells someone, if they are still there. They may have chosen a character meanwhile. */
    const tell = ({ connection }: Player | Visitor, message: ServerMessage) => {
        if (listEveryone().some((one) => one.connection === connection))
            connection.send(JSON.stringify(message));
    };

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

    /** Characters whose players left, see `nameSeat`. */
    const absent = new Map<string, Absence>();
    /** Whether a character was deleted since the world began, whose owner can still come back as another. */
    let hasDeleted = false;

    /** Names a character among those of everyone. Where nobody chooses, each owner plays only one. */
    const nameSeat = ({
        owner,
        character,
    }: Pick<Seat, 'owner' | 'character'>): string | undefined => {
        if (owner === undefined) return undefined;
        return JSON.stringify(playerKind === undefined ? [owner, character] : [owner]);
    };

    /** The saved character of someone, if the game has their class and body. */
    const findCharacter = ({ owner, character }: Seat): SavedCharacter | undefined =>
        owner === undefined ? undefined : record?.findCharacter(owner, character);
    const restore = (actor: Actor, owner: string | undefined, character: SavedCharacter) => {
        const unknown = simulation.restore(actor, character);
        if (owner !== undefined) record?.keepItems(owner, character.id, unknown);
    };

    /** Which of the world's accounts is whose, by the key of whoever has been here. */
    const accountIds = new Map<string, number>();
    /** Whose play is recorded, by the same key, as they get another account in every new world. */
    const recorded = new Set<string>();
    const keepAccount = (owner: string, account: number) => {
        accountIds.set(owner, account);
        if (recorded.has(owner)) monitor.analytics?.follow(account, true);
    };
    /**
     * The account of someone, the same for all their characters. `last` is the one that this character had
     * when it left, or in a world that was loaded.
     */
    const findAccount = (owner: string | undefined, last: number | undefined): number => {
        const known = owner === undefined ? undefined : accountIds.get(owner);
        if (known !== undefined) return known;
        const saved = (owner === undefined ? undefined : record?.findAccount(owner)) ?? {
            locker: [],
            scrap: 0,
            clothes: [],
        };
        const isFree =
            last !== undefined &&
            simulation.world.accounts?.[last] !== undefined &&
            // Two players can't both save one. Where nothing is saved, windows can share it, as characters
            // in a reported world did.
            (!record || ![...accountIds.values()].includes(last));
        // What is saved always counts, or it would be lost.
        const isEmpty =
            saved.locker.length === 0 &&
            saved.scrap === 0 &&
            saved.clothes.length === 0 &&
            saved.collection === undefined;
        if (isFree && isEmpty) {
            if (owner !== undefined) keepAccount(owner, last);
            return last;
        }
        const { account, waiting, waitingClothes } = simulation.addAccount(saved);
        if (owner !== undefined) {
            record?.keepWaiting(owner, waiting, waitingClothes);
            keepAccount(owner, account);
        }
        return account;
    };

    /** Brings what is to be saved up to date, in memory. */
    const keepRecord = () => {
        if (!record) return;
        const { world } = simulation;
        for (const { id, owner, character } of players) {
            const actor = world.actors.find((other) => other.id === id);
            if (actor && owner !== undefined) record.recordPlayer(owner, character, actor);
        }
        for (const [owner, id] of accountIds) {
            const account = world.accounts?.[id];
            if (account) record.recordAccount(owner, account);
        }
        record.recordWorld(world);
    };
    const tellProblem = ({ connection }: Player | Visitor) => {
        const message: ServerMessage = { type: 'saveProblem', text: toldProblem ?? null };
        connection.send(JSON.stringify(message));
    };
    /** Why nothing is saved, as the players know it. */
    let toldProblem = file?.problem;
    let ticksUntilSave = SAVE_TICKS;
    const saveGame = () => {
        if (!record) return;
        ticksUntilSave = SAVE_TICKS;
        try {
            keepRecord();
            file?.write(record.toData());
        } catch (error) {
            // The game goes on, and what was last saved stays as it is.
            console.error('Could not record the game:', error);
        }
        if (file?.problem === toldProblem) return;
        toldProblem = file?.problem;
        for (const one of [...players, ...visitors]) tellProblem(one);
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
        accountIds.clear();
        monitor.analytics?.leaveWorld();
        events = [];
        for (const player of players) player.missed = 0;
        recentEvents = [];
        usedCommands = [];
        asked.clear();
        absent.clear();
        hasDeleted = false;
    };

    /**
     * Starts a new world around those who are here. They keep their ids, and time goes on from where it
     * was, so that for their clients it is the same game, in which everything changed at once. Those
     * whose character isn't known there start it over, or else have to choose another.
     */
    const replaceWorld = ({ startsOver }: { startsOver: boolean }) => {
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
        for (const [index, player] of [...players].entries()) {
            const { id, owner } = player;
            const absence = own.get(id) ?? unclaimed.shift();
            if (playerKind !== undefined) player.character = findFirstCharacter(owner);
            const character = findCharacter(player);
            const before = actors.find((actor) => actor.id === id);
            if (!absence && !character && !startsOver) {
                // Its window comes back by itself, and gets the list.
                players.delete(player);
                player.connection.close();
                continue;
            }
            spawnPlayer(
                player,
                { x: index * 1.5, y: 0 },
                {
                    ...{ absence, character, id },
                    fresh: before && { ...before, class: before.kind },
                },
            );
        }
        changed = true;
        // Those who play are in what is saved from now on, and so in the lists.
        keepRecord();
        for (const browser of new Set([...visitors].map((one) => one.browser)))
            tellCharacters(browser);
    };

    /** The one that a window gets in a game where nobody chooses: the first, or a new one. */
    const findFirstCharacter = (owner: string | undefined): string =>
        (owner === undefined ? undefined : record?.listCharacters(owner)[0]?.id) ?? randomUUID();

    /** Puts a character in the world: as it left, as it was saved, or else a new one. */
    const spawnPlayer = (
        seat: Seat,
        start: Vec2,
        {
            absence,
            character,
            fresh,
            id = absence?.id,
        }: {
            absence: Absence | undefined;
            character: SavedCharacter | undefined;
            fresh: Partial<NewCharacter> | undefined;
            id?: number | undefined;
        },
    ): Actor => {
        const kind = absence?.kept.kind ?? character?.class ?? fresh?.class ?? playerKind;
        if (kind === undefined) throw new Error('A player has no character');
        const { name, body, gender } = absence?.kept ?? character ?? fresh ?? {};
        const actor = spawnActor(simulation.world, content, kind, start, {
            ...{ name, body, gender },
            ...(id !== undefined && { id }),
        });
        if (absence) simulation.resume(actor, absence);
        else if (character) restore(actor, seat.owner, character);
        actor.account = findAccount(seat.owner, actor.account);
        simulation.addClient(actor.id);
        return actor;
    };

    /** The same, from nothing. What there was is kept as a copy, whose name it returns. */
    const reset = (): string | undefined => {
        let copy: string | undefined;
        // One that is left alone loses nothing.
        if (file && record && !file.isBlocked) {
            keepRecord();
            copy = file.keepBefore('reset', record.toData());
        }
        record = newRecord();
        replaceWorld({ startsOver: true });
        saveGame();
        for (const one of listEveryone()) offerSaves(one);
        return copy;
    };

    const savedGames: SavedGames = {
        getNames: () => file?.getNames() ?? [],
        save(name, { replace }) {
            const { file: to, record: from } = getSaved();
            to.keep(name, from.toData(), { replace });
            for (const one of listEveryone()) offerSaves(one);
        },
        load(name) {
            const { file: from, record: replaced } = getSaved();
            const data = from.open(name);
            const copy = from.keepBefore('load', replaced.toData());
            const aside = from.release();
            record = newRecord(data);
            replaceWorld({ startsOver: playerKind !== undefined });
            saveGame();
            for (const one of listEveryone()) offerSaves(one);
            return { copy, ...(aside !== undefined && { aside }) };
        },
    };

    /**
     * Runs a line from the terminal, between two ticks, and answers whoever sent it. Those who are
     * choosing a character can only use the commands that need none.
     */
    const runCommand = (sender: Player | Visitor, id: number, line: string, aim: Vec2) => {
        const answer = (lines: readonly string[], end: { failed?: true; done?: true }) =>
            tell(sender, { type: 'answer', id, lines, ...end });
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
            const builds = terminal.builds && {
                ...terminal.builds,
                list: () => listBuilds(sender, terminal.builds),
            };
            const known = { content, ...(builds && { builds: [] }), saves: savedGames.getNames() };
            const say = (text: string) => answer([text], {});
            const about: GameContext = { reset, builds, savedGames, say };
            const player = 'id' in sender ? sender : undefined;
            const said = player
                ? runLine(line, worldCommands, describeWorldTo(player, aim, about), known)
                : runGameLine(line, about, known);
            usedCommands.push({ tick: world.tick, ...(player && { player: player.id }), line });
            if (usedCommands.length > MAX_COMMANDS) usedCommands.shift();
            changed = true;
            if (said instanceof Promise)
                said.then((lines) => answer(lines, { done: true })).catch(fail);
            else answer(said, { done: true });
        } catch (error) {
            fail(error);
        }
    };

    const receiveCommand = (
        sender: Player | Visitor,
        { id, line, aim }: Extract<ClientMessage, { type: 'command' }>,
    ) => betweenTicks(() => runCommand(sender, id, line, aim));

    /** Keeps a report with the world as it was after a whole tick. */
    const receiveReport = (
        reporter: Player | Visitor,
        { note, image, client, ui }: Extract<ClientMessage, { type: 'report' }>,
    ) =>
        betweenTicks(() => {
            const { world } = simulation;
            const id = 'id' in reporter ? reporter.id : undefined;
            const kind = world.actors.find((actor) => actor.id === id)?.kind;
            const name = monitor.saveReport?.({
                ...{ note, image, client, ...(ui && { ui }) },
                ...(id !== undefined && { player: { id, kind } }),
                ...{ tick: world.tick, events: recentEvents, world },
                ...(usedCommands.length > 0 && { commands: usedCommands }),
            });
            tell(reporter, { type: 'reportSaved', name: name ?? null });
        });

    /** What a command can use of the world, sent by someone in it. */
    const describeWorldTo = (player: Player, aim: Vec2, about: GameContext): WorldContext => {
        const { world } = simulation;
        const actor = world.actors.find((other) => other.id === player.id);
        if (!actor) throw new CommandError('You have no character');
        const { analytics } = monitor;
        const { account } = actor;
        const { owner } = player;
        const pointed = { x: actor.position.x + aim.x, y: actor.position.y + aim.y };
        return {
            ...about,
            ...{ content, world, player: actor, aim: pointed, simulation },
            setSpeed: (wanted) => (speed = wanted),
            record:
                analytics && account !== undefined
                    ? (isWanted) => {
                          if (owner !== undefined && isWanted) recorded.add(owner);
                          else if (owner !== undefined) recorded.delete(owner);
                          return analytics.follow(account, isWanted);
                      }
                    : undefined,
        };
    };

    /** Tells a client what `load` can go back to. */
    const offerSaves = (to: Player | Visitor) => {
        if (terminal && file) tell(to, { type: 'terminal', saves: file.getNames() });
    };

    /** Tells a client that it can use the terminal. */
    const offerTerminal = (to: Player | Visitor) => {
        if (!terminal) return;
        const { game } = terminal;
        tell(to, { type: 'terminal', ...(game !== undefined && { game }) });
        offerSaves(to);
        listBuilds(to, terminal.builds).catch((error: unknown) =>
            console.warn('Could not list what to play:', error),
        );
    };

    /** What the game can be switched to by now, which their terminal suggests from then on. */
    const listBuilds = async (to: Player | Visitor, from: BuildSwitch | undefined) => {
        const builds = await from?.list();
        if (builds) tell(to, { type: 'terminal', builds });
        return builds ?? [];
    };

    /**
     * Whose characters a window gets where nobody chooses: those of the number it asks for, or else of
     * the first that is free.
     */
    const findKey = (browser: string, window?: number) => {
        const holderOf = new Map([...players].map((player) => [player.owner, player]));
        const keyOf = (number: number) => (number === 1 ? browser : `${browser}.${number}`);
        const all = Array.from({ length: MAX_PLAYERS }, (_, index) => index + 1);
        const wanted = [...new Set(window === undefined ? all : [window, ...all])];
        const at = wanted.findIndex((number) => !holderOf.has(keyOf(number)));
        const number = wanted[at] ?? 1;
        const doubted = wanted.slice(0, at).flatMap((other) => holderOf.get(keyOf(other)) ?? []);
        return { key: keyOf(number), window: number, doubted };
    };

    const tellWindow = (player: Player) => {
        if (player.owner === undefined || player.doubted.size > 0) return;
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
        const seat = nameSeat(player);
        if (seat !== undefined && player.owner !== undefined && absence) {
            remember(seat, absence);
            record?.recordPlayer(player.owner, player.character, absence.kept);
        }
        saveGame();
        changed = true;
        if (player.browser !== undefined) tellCharacters(player.browser);
    };

    /** Tells whoever is choosing one what characters there are, by the key of their browser. */
    const tellCharacters = (browser: string, only?: Visitor, refused?: Refusal) => {
        if (!record) return;
        const played = new Set(
            [...players].filter(({ owner }) => owner === browser).map(({ character }) => character),
        );
        const list = record
            .listCharacters(browser)
            .map(({ id, name, class: kind, body, gender, experience, items }): ListedCharacter => ({
                ...{ id, class: kind, level: getLevel(content, { experience }) },
                worn: items.flatMap(({ kind, worn: slots }) => (slots ? [{ kind, slots }] : [])),
                ...(name !== undefined && { name }),
                ...(body !== undefined && { body }),
                ...(gender && { gender }),
                ...(played.has(id) && { isPlayed: true }),
            }));
        const canCreate = record.countCharacters(browser) < MAX_CHARACTERS;
        const message: ServerMessage = {
            ...{ type: 'characters', list, canCreate },
            ...(refused && { refused }),
        };
        for (const visitor of visitors)
            if (visitor.browser === browser && (!only || visitor === only))
                visitor.connection.send(JSON.stringify(message));
    };

    /**
     * Makes room for a new connection of a page that has one already. Returns who played there, who has
     * left now.
     */
    const takeOver = (browser: string | undefined, page: string | undefined) => {
        if (page === undefined) return undefined;
        const isLast = (one: Visitor | Player) => one.page === page && one.browser === browser;
        const visitor = [...visitors].find(isLast);
        const last = [...players].find(isLast);
        // Its page is still there, so others can be sure of their own numbers.
        if (last) hear(last);
        // Without this, two pages with the same id would take over from each other forever.
        const replaced: ServerMessage = { type: 'replaced' };
        for (const { connection } of [visitor, last].filter((one) => one !== undefined))
            connection.send(JSON.stringify(replaced));
        if (visitor) visitors.delete(visitor);
        if (last) leave(last);
        visitor?.connection.close();
        last?.connection.close();
        return last;
    };

    /** Lets someone play a character: one that is known, or a `fresh` one. */
    const enter = (
        connection: Connection,
        seat: Seat,
        { window = 1, doubted = [] }: { window?: number; doubted?: Iterable<Player> } = {},
        fresh?: NewCharacter,
    ): Player => {
        // Start over, unless someone who left can still come back to this world. A saved world is
        // there to be tried again, so it always starts over.
        if (players.size === 0 && ((absent.size === 0 && !hasDeleted) || saved)) startOver();
        const name = nameSeat(seat);
        const returning = name === undefined ? undefined : absent.get(name);
        const absence = returning ?? unclaimed.shift();
        const character = absence ? undefined : findCharacter(seat);
        // Whoever comes back is the same as before to the world, such as for what dropped for them.
        const start = { x: players.size * 1.5, y: 0 };
        const { id } = spawnPlayer(seat, start, { absence, character, fresh });
        if (name !== undefined) absent.delete(name);
        const player: Player = {
            id,
            ...seat,
            ...{ window, doubted: new Set(doubted) },
            connection,
            encodeSnapshot: createSnapshotEncoder(id),
            inbox: [],
            ack: 0,
            unused: 0,
            inMenu: false,
            missed: events.length,
            rift: null,
            completedRiftLevel: 0,
            riftsClosed: 0,
            lowestBacklog: Infinity,
            windowLeft: BACKLOG_WINDOW,
            excess: 0,
        };
        players.add(player);
        changed = true;
        sendJson(player, {
            ...{ type: 'welcome', playerId: id },
            ...(playerKind === undefined && { character: seat.character }),
            ...((absence ?? character) && { isBack: true }),
        });
        if (toldProblem !== undefined) tellProblem(player);
        offerTerminal(player);
        return player;
    };

    /** For a game in which nobody chooses. */
    const enterAtOnce = (
        connection: Connection,
        browser?: string,
        { window: wantedWindow, page }: { window?: number; page?: string } = {},
    ): Player | undefined => {
        const last = takeOver(browser, page);
        if (players.size >= MAX_PLAYERS) {
            connection.close();
            return undefined;
        }
        const { key, window, doubted } =
            browser === undefined
                ? { key: undefined, window: 1, doubted: [] }
                : findKey(browser, last ? last.window : wantedWindow);
        const character = findFirstCharacter(key);
        const seat = { owner: key, character, browser, page };
        const player = enter(connection, seat, {
            window,
            doubted: [...doubted, ...(last ? last.doubted : [])],
        });
        tellWindow(player);
        return player;
    };

    /** Shows someone their characters. Nobody can have any without a key. */
    const arrive = (
        connection: Connection,
        browser: string | undefined,
        page: string | undefined,
    ): Visitor | undefined => {
        takeOver(browser, page);
        if (!browser || visitors.size >= MAX_VISITORS) {
            connection.close();
            return undefined;
        }
        const visitor = { connection, browser, page };
        visitors.add(visitor);
        // With nothing to choose from, they should know why.
        if (toldProblem !== undefined) tellProblem(visitor);
        tellCharacters(browser);
        offerTerminal(visitor);
        return visitor;
    };

    const isPlayed = (owner: string, character: string) =>
        [...players].some((one) => one.owner === owner && one.character === character);
    const isListed = (owner: string, character: string) =>
        record?.listCharacters(owner).some(({ id }) => id === character) === true;

    /** Keeps a copy of everything before a character is deleted. Returns whether that worked. */
    const copyBeforeDeleting = (): boolean => {
        // Without a file, nothing lasts anyway.
        if (!file || !record) return true;
        try {
            // From a file that is left alone, nothing can be deleted either: it would only seem so.
            if (file.isBlocked) return false;
            keepRecord();
            file.keepBefore('delete', record.toData());
            return true;
        } catch (error) {
            console.warn(
                'No character was deleted:',
                error instanceof Error ? error.message : error,
            );
            return false;
        }
    };

    /** Deletes one of a visitor's characters for good, or tells them why not. */
    const deleteCharacter = (visitor: Visitor, character: string): void => {
        // They may have started to play meanwhile.
        if (!visitors.has(visitor) || !record) return;
        const { browser: owner } = visitor;
        const refuse = (why: Refusal) => tellCharacters(owner, visitor, why);
        if (!isListed(owner, character)) return refuse('unknown');
        if (isPlayed(owner, character)) return refuse('played');
        if (!copyBeforeDeleting()) return refuse('noCopy');
        const bringBack = record.deleteCharacter(owner, character);
        saveGame();
        // Still in the file, it would be back after a restart.
        if (file?.problem !== undefined) {
            bringBack();
            return refuse('notSaved');
        }
        const seat = nameSeat({ owner, character });
        if (seat !== undefined && absent.delete(seat)) hasDeleted = true;
        tellCharacters(owner);
        for (const one of listEveryone()) offerSaves(one);
    };

    /** Lets a visitor play what they ask for, or tells them why not. */
    const choose = (
        visitor: Visitor,
        message: Extract<ClientMessage, { type: 'play' | 'create' }>,
    ): Player | undefined => {
        // They may have asked twice, or left meanwhile.
        if (!visitors.has(visitor) || !record) return undefined;
        const { connection, browser, page } = visitor;
        const fresh = message.type === 'create' ? message.character : undefined;
        const character = message.type === 'play' ? message.id : randomUUID();
        const isKnown = fresh
            ? Object.hasOwn(content.classes ?? {}, fresh.class) &&
              canHaveBody(content, fresh.class, fresh.body)
            : isListed(browser, character);
        const refuse = (why: Refusal) => {
            tellCharacters(browser, visitor, why);
            return undefined;
        };
        if (!isKnown) return refuse('unknown');
        if (isPlayed(browser, character)) return refuse('played');
        if (fresh && record.countCharacters(browser) >= MAX_CHARACTERS) return refuse('tooMany');
        if (players.size >= MAX_PLAYERS) return refuse('full');
        const seat = { owner: browser, character, browser, page };
        const player = enter(connection, seat, {}, fresh);
        visitors.delete(visitor);
        // A new one is there to stay from now on.
        if (fresh) saveGame();
        tellCharacters(browser);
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
            const happened = await simulation.step(inputs);
            monitor.analytics?.watch({ content, world, inputs, events: happened });
            for (const event of happened) {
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
        const {
            tick,
            rift,
            plainEntities,
            drops,
            ties,
            accounts,
            handling,
            riftsClosed = 0,
        } = world;
        const completedRiftLevel = getCompletedRiftLevel(content, world);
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
            if (player.completedRiftLevel !== completedRiftLevel) {
                player.completedRiftLevel = completedRiftLevel;
                sendJson(player, { type: 'completedRiftLevel', level: completedRiftLevel });
            }
            if (player.riftsClosed !== riftsClosed) {
                player.riftsClosed = riftsClosed;
                sendJson(player, { type: 'riftsClosed', count: riftsClosed });
            }
            if (player.handling !== handling) {
                player.handling = handling;
                sendJson(player, { type: 'handling', handling: handling ?? {} });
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
                    speed,
                    ack: player.ack,
                    actors,
                    plainEntities,
                    drops,
                    ...(ties && { ties }),
                    ...(accounts && { accounts }),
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
        get speed() {
            return speed;
        },

        join(connection, key, from) {
            let visitor: Visitor | undefined;
            let player: Player | undefined;
            let closed = false;
            connection.onMessage((data) => {
                const message = parseClientMessage(data);
                if (visitor && visitors.has(visitor)) {
                    const chooser = visitor;
                    if (message?.type === 'play' || message?.type === 'create')
                        betweenTicks(() => (player = choose(chooser, message) ?? player));
                    if (message?.type === 'delete')
                        betweenTicks(() => deleteCharacter(chooser, message.id));
                    if (message?.type === 'command') receiveCommand(chooser, message);
                    if (message?.type === 'report') receiveReport(chooser, message);
                    return;
                }
                if (!player || !players.has(player)) return;
                hear(player);
                if (!message) return;
                if (message.type === 'input') {
                    receiveInput(player, message.input, message.seq);
                } else if (message.type === 'menu') {
                    player.inMenu = message.open;
                    changed = true;
                } else if (
                    message.type === 'play' ||
                    message.type === 'create' ||
                    message.type === 'delete'
                ) {
                    // They play one already.
                } else if (message.type === 'skills') {
                    const { id } = player;
                    betweenTicks(() => {
                        const actor = simulation.world.actors.find((other) => other.id === id);
                        if (actor) applySkillChoice(content, actor, message.choice);
                        changed = true;
                    });
                } else if (message.type === 'class') {
                    if (playerKind === undefined) return;
                    const { id } = player;
                    const { kind } = message;
                    if (!listPlayerKinds(content).includes(kind)) return;
                    betweenTicks(() => {
                        simulation.changeKind(id, kind);
                        changed = true;
                    });
                } else if (message.type === 'command') {
                    receiveCommand(player, message);
                } else if (message.type === 'ping') {
                    sendJson(player, { type: 'pong', at: message.at });
                } else if (message.type === 'report') {
                    receiveReport(player, message);
                } else if (message.type === 'attention') {
                    const { attention } = message;
                    monitor.analytics?.attend(simulation.world, player.id, attention);
                } else if (message.type === 'soundVote') {
                    const { sound, verdict, comment } = message;
                    monitor.saveSoundVote?.({ player: player.id, sound, verdict, comment });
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
                    if (visitor) visitors.delete(visitor);
                    if (player) leave(player);
                });
            });
            betweenTicks(() => {
                if (closed) return;
                if (playerKind === undefined) visitor = arrive(connection, key, from?.page);
                else player = enterAtOnce(connection, key, from);
            });
        },

        change(act) {
            betweenTicks(() => {
                act(simulation);
                changed = true;
            });
        },

        announceRestart() {
            const restarting: ServerMessage = { type: 'restarting' };
            for (const { connection } of [...players, ...visitors])
                connection.send(JSON.stringify(restarting));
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
