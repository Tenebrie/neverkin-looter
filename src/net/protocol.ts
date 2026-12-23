import type { Verdict } from '../sim/combat.ts';
import type { ItemAction } from '../sim/inventory.ts';
import type { Rift, RiftStatus } from '../sim/rift.ts';
import type { ActorInput, SkillSlot, Vec2 } from '../sim/world.ts';
import type { Message } from './connection.ts';

export const DEFAULT_PORT = 7777;
/** In the server's address, tells who is joining. */
export const PLAYER_PARAM = 'player';
/** Which window of their browser it is, if it has been told before. */
export const WINDOW_PARAM = 'window';
/** Which page it is. A new connection of the same page takes the place of the last one. */
export const PAGE_PARAM = 'page';
export const MAX_PLAYERS = 4;

/** Ticks between two snapshots. */
export const SNAPSHOT_TICKS = 2;

/** How the picture in a report starts. */
export const JPEG_DATA_URL = 'data:image/jpeg;base64,';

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
    | { type: 'stats'; stats: Record<string, unknown> }
    /**
     * A line typed into the terminal, answered with `answer`. `aim` is where on the ground the player
     * points, from their character, who may just have been taken somewhere else. Refused unless the
     * server has said `terminal`.
     */
    | { type: 'command'; id: number; line: string; aim: Vec2 }
    /**
     * A problem the player saw, answered with `reportSaved`. `image` is a JPEG data URL of the view,
     * `client` is whatever helps to reproduce it, and `ui` what the interface showed.
     */
    | {
          type: 'report';
          note: string;
          image: string;
          client: Record<string, unknown>;
          ui?: Record<string, unknown>;
      };

/** Sent as JSON. Snapshots are binary instead, see `snapshot.ts`. */
export type ServerMessage =
    /**
     * `isBack` is set for a character that was played before, and so has a class already.
     */
    | { type: 'welcome'; playerId: number; isBack?: true }
    /**
     * The number of the window, to come back with for the same character. Only comes once it is sure
     * that those with an earlier choice are still there, rather than lost without a word.
     */
    | { type: 'window'; number: number }
    /** Another connection of the same page has taken over. This one closes, and shouldn't come back. */
    | { type: 'replaced' }
    | { type: 'pong'; at: number }
    /** Sent before the first snapshot it applies to. */
    | { type: 'rift'; rift: Rift | null }
    /** The same rift as before, but further along. Its map is large, so that is only sent once. */
    | { type: 'riftStatus'; status: RiftStatus }
    /** The highest level that rifts can be opened at, when it isn't 1 or has changed. */
    | { type: 'openRiftLevel'; level: number }
    /** The name a report is kept under, or null if it wasn't kept. */
    | { type: 'reportSaved'; name: string | null }
    /**
     * The server takes commands from the terminal. `builds` are the names that the game can be switched
     * to, if it can, and `saves` those of saved games. Either comes when it is known or has changed.
     */
    | { type: 'terminal'; builds?: readonly string[]; saves?: readonly string[] }
    /** Why nothing is saved at the moment, or null once it is again. */
    | { type: 'saveProblem'; text: string | null }
    /** What the command with this id says, perhaps in several parts. Unless `done`, more follows. */
    | { type: 'answer'; id: number; lines: readonly string[]; failed?: true; done?: true }
    /** The server is about to restart with another build, so the page has to load again as well. */
    | { type: 'restarting' };

/** Longer lines are not from anyone who types. */
const MAX_LINE = 2000;
/** Names in content are much shorter. */
const MAX_NAME = 64;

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
    if (message.type === 'class' && isName(message.kind)) {
        return { type: 'class', kind: message.kind };
    }
    if (
        message.type === 'command' &&
        isCount(message.id) &&
        typeof message.line === 'string' &&
        message.line.length <= MAX_LINE &&
        isVec2(message.aim)
    ) {
        const { id, line, aim } = message;
        return { type: 'command', id, line, aim: { x: aim.x, y: aim.y } };
    }
    if (message.type === 'ping' && typeof message.at === 'number') {
        return { type: 'ping', at: message.at };
    }
    if (message.type === 'stats' && isRecord(message.stats)) {
        return { type: 'stats', stats: message.stats };
    }
    if (
        message.type === 'report' &&
        typeof message.note === 'string' &&
        typeof message.image === 'string' &&
        message.image.startsWith(JPEG_DATA_URL) &&
        isRecord(message.client) &&
        (message.ui === undefined || isRecord(message.ui))
    ) {
        const { note, image, client, ui } = message;
        return { type: 'report', note, image, client, ...(ui && { ui }) };
    }
    if (message.type === 'input' && isCount(message.seq) && isRecord(message.input)) {
        const { move, aim, skill, interact, choice, item, saw, verdicts } = message.input;
        if (!isVec2(move) || !isVec2(aim)) return undefined;
        const action = item === undefined ? undefined : toItemAction(item);
        if (item !== undefined && !action) return undefined;
        if (skill !== undefined && !isSkillSlot(skill)) return undefined;
        if (choice !== undefined && !isCount(choice)) return undefined;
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
                ...(choice !== undefined && { choice }),
                ...(action && { item: action }),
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

/**
 * A name of something in content, such as a slot. Never one that every object has a property by, such
 * as `constructor`, which would be found wherever it is looked up.
 */
function isName(value: unknown): value is string {
    return typeof value === 'string' && value.length <= MAX_NAME && !(value in Object.prototype);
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

/** A copy with nothing but what belongs in the action. */
function toItemAction(value: unknown): ItemAction | undefined {
    if (!isRecord(value)) return undefined;
    const { type } = value;
    if (type === 'pickUp') {
        if (!isCount(value.drop)) return undefined;
        return { type, drop: value.drop, ...(value.toHand === true && { toHand: true }) };
    }
    if (type === 'take' || type === 'equip')
        return isCount(value.item) ? { type, item: value.item } : undefined;
    if (type === 'wear' || type === 'unequip')
        return isName(value.slot) ? { type, slot: value.slot } : undefined;
    if (type === 'drop' || type === 'stow') return { type };
    if (type !== 'put' || !isRecord(value.spot)) return undefined;
    const { x, y, turns } = value.spot;
    if (!Number.isInteger(x) || !Number.isInteger(y)) return undefined;
    if (turns !== 0 && turns !== 1 && turns !== 2 && turns !== 3) return undefined;
    return { type, spot: { x: x as number, y: y as number, turns } };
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
