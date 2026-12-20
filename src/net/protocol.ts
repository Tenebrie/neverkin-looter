import type { Verdict } from '../sim/combat.ts';
import type { Rift, RiftStatus } from '../sim/rift.ts';
import type { ActorInput, SkillSlot, Vec2 } from '../sim/world.ts';
import type { Message } from './connection.ts';

export const DEFAULT_PORT = 7777;
/** In the server's address, tells who is joining. */
export const PLAYER_PARAM = 'player';
export const MAX_PLAYERS = 4;

/** Ticks between two snapshots. */
export const SNAPSHOT_TICKS = 2;

export type ClientMessage =
    /** One tick of input. `seq` counts up by one each time. */
    | { type: 'input'; seq: number; input: ActorInput }
    /** Whether the player is in a fullscreen menu. The game pauses while everyone is. */
    | { type: 'menu'; open: boolean }
    /** Asks to play as another class, one of `Content.classes`. */
    | { type: 'class'; kind: string }
    /** Answered with a `pong` right away. `at` is in the client's own time. */
    | { type: 'ping'; at: number }
    /** Measurements for the server's log. Development only. */
    | { type: 'stats'; stats: Record<string, unknown> };

/** Sent as JSON. Snapshots are binary instead, see `snapshot.ts`. */
export type ServerMessage =
    | { type: 'welcome'; playerId: number }
    | { type: 'pong'; at: number }
    /** Sent before the first snapshot it applies to. */
    | { type: 'rift'; rift: Rift | null }
    /** The same rift as before, but further along. Its map is large, so that is only sent once. */
    | { type: 'riftStatus'; status: RiftStatus };

/** Returns undefined for anything malformed, so a broken client can't crash the server. */
export function parseClientMessage(data: Message): ClientMessage | undefined {
    if (typeof data !== 'string') return undefined;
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
    if (message.type === 'class' && typeof message.kind === 'string') {
        return { type: 'class', kind: message.kind };
    }
    if (message.type === 'ping' && typeof message.at === 'number') {
        return { type: 'ping', at: message.at };
    }
    if (message.type === 'stats' && isRecord(message.stats)) {
        return { type: 'stats', stats: message.stats };
    }
    if (message.type === 'input' && isCount(message.seq) && isRecord(message.input)) {
        const { move, aim, skill, interact, saw, verdicts } = message.input;
        if (!isVec2(move) || !isVec2(aim)) return undefined;
        if (skill !== undefined && !isSkillSlot(skill)) return undefined;
        if (saw !== undefined && !Number.isFinite(saw)) return undefined;
        if (verdicts !== undefined && !isVerdicts(verdicts)) return undefined;
        return {
            type: 'input',
            seq: message.seq,
            input: {
                move,
                aim,
                ...(skill !== undefined && { skill }),
                ...(interact === true && { interact }),
                ...(saw !== undefined && { saw: saw as number }),
                ...(verdicts && { verdicts }),
            },
        };
    }
    return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

/** Counters are sent back as 32 bits. */
function isCount(value: unknown): value is number {
    return Number.isInteger(value) && (value as number) >= 0 && (value as number) < 2 ** 32;
}

function isSkillSlot(value: unknown): value is SkillSlot {
    const named: readonly unknown[] = ['secondary', 'dodge', 'recall'];
    return typeof value === 'number' || named.includes(value);
}

function isVec2(value: unknown): value is Vec2 {
    return isRecord(value) && Number.isFinite(value.x) && Number.isFinite(value.y);
}

function isVerdicts(value: unknown): value is Verdict[] {
    return (
        Array.isArray(value) &&
        value.every(
            (item: unknown) =>
                isRecord(item) && typeof item.hitId === 'number' && isVec2(item.position),
        )
    );
}
