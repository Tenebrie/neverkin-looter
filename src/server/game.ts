import { setImmediate } from 'node:timers/promises';
import type { Connection, Message } from '../net/connection.ts';
import type { ServerMessage } from '../net/protocol.ts';
import { MAX_PLAYERS, parseClientMessage, SNAPSHOT_TICKS } from '../net/protocol.ts';
import type { TimedEvent } from '../net/snapshot.ts';
import { createSnapshotEncoder } from '../net/snapshot.ts';
import type { Content } from '../sim/content.ts';
import type { Rift } from '../sim/rift.ts';
import type { Host, Simulation } from '../sim/simulation.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { ActorInput, World } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';

const defaultHost: Host = {
  settle: () => setImmediate(),
  onError: (error) => console.error('A skill failed:', error),
  // Client and server run the same code, so until we see real numbers, treat these as bugs.
  onDisagreement: ({ tick, actor, distance }) =>
    console.warn(`Tick ${tick}: player ${actor} claims to be ${distance.toFixed(2)} units away`),
};

/** Beyond this many waiting inputs, catch up at once rather than lag further behind. */
const MAX_BACKLOG = 8;
/** How many ticks to watch the backlog before deciding that part of it isn't needed. */
const BACKLOG_WINDOW = 30;

export interface Game {
  readonly world: World;
  join(connection: Connection): void;
  /** Call at the simulation rate, also while paused. Wait for it before calling again. */
  tick(): Promise<void>;
}

/** Receives measurements. */
export interface Monitor {
  record(name: string, value: number): void;
  /** What a client measured itself. */
  report(player: number, stats: Record<string, unknown>): void;
}

const silent: Monitor = { record() {}, report() {} };

/** Players only hear about actors this close to them, which is a little more than they can see. */
const VIEW_DISTANCE = 32;

/** Attacks not judged after this many ticks are counted as unanswered. */
const UNANSWERED_TICKS = 30;

interface Player {
  id: number;
  connection: Connection;
  encodeSnapshot: ReturnType<typeof createSnapshotEncoder>;
  /** Inputs received but not yet used. */
  inbox: ActorInput[];
  lastSeq: number;
  inMenu: boolean;
  /** As last sent. */
  rift: Rift | null;
  /** The smallest backlog during the current window, and how many ticks of it remain. */
  lowestBacklog: number;
  windowLeft: number;
  /** Waiting inputs that turned out not to be needed, to be worked off. */
  excess: number;
}

/**
 * Normally one input per tick, so players move evenly even if their inputs arrive in clumps. Late
 * inputs leave a backlog that absorbs the next delay. If it never runs low, it is worked off.
 */
function takeInputs(player: Player): ActorInput[] {
  let count = Math.max(1, player.inbox.length - MAX_BACKLOG);
  if (player.excess > 0) {
    player.excess--;
    count++;
  }
  const taken = player.inbox.splice(0, count);

  player.lowestBacklog = Math.min(player.lowestBacklog, player.inbox.length);
  if (--player.windowLeft <= 0) {
    player.excess = player.lowestBacklog;
    player.lowestBacklog = Infinity;
    player.windowLeft = BACKLOG_WINDOW;
  }
  return taken;
}

/** The authoritative game. Knows nothing about sockets or clocks. */
export function createGame(
  content: Content,
  playerKind: string,
  newSeed: () => number = Date.now,
  host: Partial<Host> = {},
  monitor: Monitor = silent,
): Game {
  const players = new Set<Player>();
  const newSimulation = (): Simulation =>
    createSimulation(content, createWorld(newSeed()), {
      ...defaultHost,
      ...host,
      onDisagreement(disagreement) {
        monitor.record(`disagreement.${disagreement.actor}`, disagreement.distance);
        (host.onDisagreement ?? defaultHost.onDisagreement)(disagreement);
      },
    });
  let simulation = newSimulation();
  let events: TimedEvent[] = [];
  /** Set when players must hear something right away, even if the game is paused. */
  let changed = false;
  let ticking = false;
  const postponed: (() => void)[] = [];

  /** Messages can arrive while a tick waits for abilities, but the world may not change then. */
  const betweenTicks = (change: () => void) => {
    if (ticking) postponed.push(change);
    else change();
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
    player.inbox.push(input);
    player.lastSeq = seq;
    for (const { hitId } of input.verdicts ?? []) {
      const landedAt = asked.get(hitId);
      if (landedAt === undefined) continue;
      monitor.record(`verdictTicks.${player.id}`, simulation.world.tick - landedAt);
      asked.delete(hitId);
    }
  };

  const enter = (connection: Connection): Player | undefined => {
    if (players.size >= MAX_PLAYERS) {
      connection.close();
      return undefined;
    }
    if (players.size === 0) {
      simulation = newSimulation();
      events = [];
      asked.clear();
    }
    const start = { x: players.size * 1.5, y: 0 };
    const { id } = spawnActor(simulation.world, content, playerKind, start);
    simulation.addJudge(id);
    const player: Player = {
      id,
      connection,
      encodeSnapshot: createSnapshotEncoder(id),
      inbox: [],
      lastSeq: 0,
      inMenu: false,
      rift: null,
      lowestBacklog: Infinity,
      windowLeft: BACKLOG_WINDOW,
      excess: 0,
    };
    players.add(player);
    changed = true;
    sendJson(player, { type: 'welcome', playerId: id });
    return player;
  };

  const advance = async () => {
    // Also true for an empty server, which then costs nothing.
    const paused = [...players].every(({ inMenu }) => inMenu);
    const { world } = simulation;
    if (!paused) {
      for (const { id, inbox } of players) {
        monitor.record(`backlog.${id}`, inbox.length);
        if (inbox.length === 0) monitor.record(`starved.${id}`, 1);
      }
      monitor.record('actors', world.actors.length);
      const inputs = new Map([...players].map((player) => [player.id, takeInputs(player)]));
      for (const event of await simulation.step(inputs)) {
        events.push({ tick: world.tick, event });
        if (event.type === 'incoming') asked.set(event.hitId, world.tick);
      }
      for (const [hitId, landedAt] of asked) {
        if (world.tick - landedAt <= UNANSWERED_TICKS) continue;
        monitor.record('unanswered', 1);
        asked.delete(hitId);
      }
    }

    if (!changed && (paused || world.tick % SNAPSHOT_TICKS !== 0)) return;
    changed = false;
    const { tick, rift } = world;
    for (const player of players) {
      if (player.rift !== rift) {
        player.rift = rift;
        sendJson(player, { type: 'rift', rift });
      }
      const own = world.actors.find(({ id }) => id === player.id);
      const actors = world.actors.filter(
        ({ position }) =>
          own &&
          Math.hypot(position.x - own.position.x, position.y - own.position.y) <= VIEW_DISTANCE,
      );
      // Inputs still in the inbox haven't been used yet.
      const ack = player.lastSeq - player.inbox.length;
      // Only the target has to judge an incoming attack.
      const relevant = events.filter(
        ({ event }) => event.type !== 'incoming' || event.target === player.id,
      );
      send(player, player.encodeSnapshot({ tick, paused, ack, actors, events: relevant }));
    }
    events = [];
  };

  return {
    get world() {
      return simulation.world;
    },

    join(connection) {
      let player: Player | undefined;
      let closed = false;
      connection.onMessage((data) => {
        const message = parseClientMessage(data);
        if (!player || !message) return;
        if (message.type === 'input') {
          receiveInput(player, message.input, message.seq);
        } else if (message.type === 'menu') {
          player.inMenu = message.open;
          changed = true;
        } else if (message.type === 'ping') {
          sendJson(player, { type: 'pong', at: message.at });
        } else {
          monitor.report(player.id, message.stats);
        }
      });
      connection.onClose(() => {
        closed = true;
        betweenTicks(() => {
          if (!player) return;
          players.delete(player);
          simulation.removeActor(player.id);
          changed = true;
        });
      });
      betweenTicks(() => {
        if (!closed) player = enter(connection);
      });
    },

    async tick() {
      ticking = true;
      try {
        await advance();
      } finally {
        ticking = false;
        for (const change of postponed.splice(0)) change();
      }
    },
  };
}
