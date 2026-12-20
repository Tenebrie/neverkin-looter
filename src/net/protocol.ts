import type { Verdict } from '../sim/combat.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Actor, ActorInput, Vec2 } from '../sim/world.ts';

export const DEFAULT_PORT = 7777;
export const MAX_PLAYERS = 4;

/** Ticks between two snapshots. */
export const SNAPSHOT_TICKS = 2;

export type ClientMessage =
  /** One tick of input. `seq` counts up by one each time. */
  | { type: 'input'; seq: number; input: ActorInput }
  /** Whether the player is in a fullscreen menu. The game pauses while everyone is. */
  | { type: 'menu'; open: boolean }
  /** Answered with a `pong` right away. `at` is in the client's own time. */
  | { type: 'ping'; at: number }
  /** Measurements for the server's log. Development only. */
  | { type: 'stats'; stats: Record<string, unknown> };

export type ServerMessage =
  { type: 'welcome'; playerId: number } | { type: 'pong'; at: number } | Snapshot;

export interface Snapshot {
  type: 'snapshot';
  tick: number;
  paused: boolean;
  /** The last input from the receiving player that this includes. */
  ack: number;
  actors: Actor[];
  /** Everything that happened since the previous snapshot. */
  events: TimedEvent[];
}

export interface TimedEvent {
  tick: number;
  event: SimEvent;
}

/** Returns undefined for anything malformed, so a broken client can't crash the server. */
export function parseClientMessage(data: string): ClientMessage | undefined {
  let message: unknown;
  try {
    message = JSON.parse(data);
  } catch {
    return undefined;
  }
  if (!isRecord(message)) return undefined;

  if (message.type === 'menu' && typeof message.open === 'boolean') {
    return { type: 'menu', open: message.open };
  }
  if (message.type === 'ping' && typeof message.at === 'number') {
    return { type: 'ping', at: message.at };
  }
  if (message.type === 'stats' && isRecord(message.stats)) {
    return { type: 'stats', stats: message.stats };
  }
  if (message.type === 'input' && Number.isSafeInteger(message.seq) && isRecord(message.input)) {
    const { move, aim, skill, verdicts } = message.input;
    if (!isVec2(move) || !isVec2(aim)) return undefined;
    if (skill !== undefined && typeof skill !== 'number') return undefined;
    if (verdicts !== undefined && !isVerdicts(verdicts)) return undefined;
    return {
      type: 'input',
      seq: message.seq as number,
      input: { move, aim, ...(skill !== undefined && { skill }), ...(verdicts && { verdicts }) },
    };
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isVec2(value: unknown): value is Vec2 {
  return isRecord(value) && Number.isFinite(value.x) && Number.isFinite(value.y);
}

function isVerdicts(value: unknown): value is Verdict[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item: unknown) => isRecord(item) && typeof item.hitId === 'number' && isVec2(item.position),
    )
  );
}
