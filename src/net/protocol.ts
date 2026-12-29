import type { Attention } from './attention.ts';
import { toAttention } from './attention.ts';
import type { Verdict } from '../sim/combat.ts';
import type { ItemAction } from '../sim/inventory.ts';
import type { Rift, RiftStatus } from '../sim/rift.ts';
import type { SkillChoice } from '../sim/skillChoice.ts';
import { OPEN_SLOTS } from '../sim/skillChoice.ts';
import type { ActorInput, Gender, Handling, SkillSlot, Vec2 } from '../sim/world.ts';
import { GENDERS } from '../sim/world.ts';
import { toCharacterName } from './characterName.ts';
import type { Message } from './connection.ts';

export const DEFAULT_PORT = 7777;
/** In the server's address, tells who is joining. */
export const PLAYER_PARAM = 'player';
/** Which window of their browser it is, if it has been told before. */
export const WINDOW_PARAM = 'window';
/** Which page it is. A new connection of the same page takes the place of the last one. */
export const PAGE_PARAM = 'page';
export const MAX_PLAYERS = 4;
/** How many characters one player can have. */
export const MAX_CHARACTERS = 12;

/** Ticks between two snapshots. */
export const SNAPSHOT_TICKS = 2;

/** How the picture in a report starts. */
export const JPEG_DATA_URL = 'data:image/jpeg;base64,';

/** What a player can say about a sound: never again, more like it, or neither after all. */
export const SOUND_VERDICTS = ['out', 'more', 'none'] as const;
export type SoundVerdict = (typeof SOUND_VERDICTS)[number];

/** What a player thinks of a sound. */
export interface SoundOpinion {
    verdict: SoundVerdict;
    /** Why it works or doesn't, in their words. May be empty. */
    comment: string;
}
/** How long such a comment can be. */
export const MAX_SOUND_COMMENT = 300;

/** A copy of an opinion, or undefined if it is malformed. */
export function toSoundOpinion(value: Record<string, unknown>): SoundOpinion | undefined {
    const verdict = SOUND_VERDICTS.find((one) => one === value.verdict);
    const { comment } = value;
    if (!verdict || typeof comment !== 'string' || comment.length > MAX_SOUND_COMMENT)
        return undefined;
    return { verdict, comment };
}

/** What someone chooses for a new character. */
export interface NewCharacter {
    name: string;
    /** A key into `Content.classes`, and one of its `bodies`. */
    class: string;
    body: string;
    gender: Gender;
}

/** One of a player's characters, as they see it in their list. */
export interface ListedCharacter extends Partial<Omit<NewCharacter, 'class'>> {
    id: string;
    class: string;
    level: number;
    /** What it wears, to show it. An item for both hands is in both slots. */
    worn: readonly { kind: string; slots: readonly string[] }[];
    /** Another window plays it right now. */
    isPlayed?: true;
}

/** Why someone can't have what they asked for, see `characters` in `ServerMessage`. */
export type Refusal =
    /** Another window plays that character. */
    | 'played'
    /** There is no such character, or no such class or body. */
    | 'unknown'
    /** They have `MAX_CHARACTERS` already. */
    | 'tooMany'
    /** There are `MAX_PLAYERS` in the game. */
    | 'full'
    /** No copy of the save could be kept, without which nothing is deleted. */
    | 'noCopy'
    /** The save can't be written, so that whoever is deleted would come back. */
    | 'notSaved';

export type ClientMessage =
    /** Asks to play one of the `characters`, by its id. Only for those who play none yet. */
    | { type: 'play'; id: string }
    /** Asks for a new character, and to play it. */
    | { type: 'create'; character: NewCharacter }
    /** Asks to delete one of the `characters`, which nobody plays. Only for those who play none. */
    | { type: 'delete'; id: string }
    /** One tick of input. `seq` counts up by one each time. */
    | { type: 'input'; seq: number; input: ActorInput }
    /** Whether the player is in a fullscreen menu. The game pauses while everyone is. */
    | { type: 'menu'; open: boolean }
    /**
     * Asks to be another kind of player. Only where the server gives everyone a character at once, as
     * for tests. Elsewhere, a class is for good.
     */
    | { type: 'class'; kind: string }
    /** Answered with a `pong` right away. `at` is in the client's own time. */
    | { type: 'ping'; at: number }
    /** Measurements for the server's log. Development only. */
    | { type: 'stats'; stats: Record<string, unknown> }
    /**
     * Which skills the player has in which slots, chosen while the game is paused, when no input is used. While it
     * runs, the choice goes with an input.
     */
    | { type: 'skills'; choice: SkillChoice }
    /** Where the player's attention went, for their analytics. Not kept unless they want that. */
    | { type: 'attention'; attention: Attention }
    /** What the player thinks of a sound, by the name of its file, for the server's log. */
    | ({ type: 'soundVote'; sound: string } & SoundOpinion)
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
     * What there is to choose from, for someone who plays no character yet. Sent as they connect, and
     * whenever it changes. With `refused`, it answers what they asked for.
     */
    | {
          type: 'characters';
          list: readonly ListedCharacter[];
          canCreate: boolean;
          refused?: Refusal;
      }
    /**
     * They play a character from now on. `character` is its id in their list, to ask for it again
     * after a reload. Missing if the server gave them one at once, as for tests. `isBack` is set for one
     * that was played before, and so has a class already.
     */
    | { type: 'welcome'; playerId: number; character?: string; isBack?: true }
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
    /** See `getCompletedRiftLevel`, when it isn't 0 or has changed. */
    | { type: 'completedRiftLevel'; level: number }
    /** See `World.riftsClosed`, when it isn't 0 or has changed. */
    | { type: 'riftsClosed'; count: number }
    /** See `World.handling`, when it has changed. */
    | { type: 'handling'; handling: Handling }
    /** The name a report is kept under, or null if it wasn't kept. */
    | { type: 'reportSaved'; name: string | null }
    /**
     * The server takes commands from the terminal. `builds` are the branches that the game can be switched
     * to, if it can, and `saves` those of saved games. Either comes when it is known or has changed. `game` comes
     * first, and is another one whenever a different game is played, see `TerminalAccess`.
     */
    | {
          type: 'terminal';
          game?: string;
          builds?: readonly { name: string; committedAt?: number }[];
          saves?: readonly string[];
      }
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
    if (message.type === 'play' && isName(message.id)) return { type: 'play', id: message.id };
    if (message.type === 'delete' && isName(message.id)) return { type: 'delete', id: message.id };
    if (message.type === 'create') {
        const character = toNewCharacter(message.character);
        return character && { type: 'create', character };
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
    if (message.type === 'skills') {
        const choice = toSkillChoice(message.choice);
        return choice && { type: 'skills', choice };
    }
    if (message.type === 'attention' && isRecord(message.attention)) {
        const attention = toAttention(message.attention);
        return attention && { type: 'attention', attention };
    }
    if (message.type === 'soundVote' && isName(message.sound)) {
        const opinion = toSoundOpinion(message);
        return opinion && { type: 'soundVote', sound: message.sound, ...opinion };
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
        const { move, aim, ally, skill, interact, choice, difficulty } = message.input;
        const { ride, item, skillChoice, saw, heard, verdicts } = message.input;
        if (!isVec2(move) || !isVec2(aim)) return undefined;
        const action = item === undefined ? undefined : toItemAction(item);
        if (item !== undefined && !action) return undefined;
        const chosen = skillChoice === undefined ? undefined : toSkillChoice(skillChoice);
        if (skillChoice !== undefined && !chosen) return undefined;
        if (ally !== undefined && !isCount(ally)) return undefined;
        if (skill !== undefined && !isSkillSlot(skill)) return undefined;
        if (choice !== undefined && !isCount(choice)) return undefined;
        // Whether there is such a difficulty is up to the game.
        if (difficulty !== undefined && !isName(difficulty)) return undefined;
        if (interact !== undefined && interact !== true && !isCount(interact)) return undefined;
        if (ride !== undefined && ride !== 'off' && !isCount(ride)) return undefined;
        if (saw !== undefined && !Number.isFinite(saw)) return undefined;
        if (heard !== undefined && !isCount(heard)) return undefined;
        if (verdicts !== undefined && !isVerdicts(verdicts)) return undefined;
        return {
            type: 'input',
            seq: message.seq,
            input: {
                move,
                aim,
                ...(ally !== undefined && { ally }),
                ...(skill !== undefined && { skill }),
                ...(interact !== undefined && { interact }),
                ...(choice !== undefined && { choice }),
                ...(difficulty !== undefined && { difficulty }),
                ...(ride !== undefined && { ride }),
                ...(action && { item: action }),
                ...(chosen && { skillChoice: chosen }),
                ...(saw !== undefined && { saw: saw as number }),
                ...(heard !== undefined && { heard }),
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

/** A copy with nothing but what belongs to it. Whether the class can have that body is up to the game. */
function toNewCharacter(value: unknown): NewCharacter | undefined {
    if (!isRecord(value) || typeof value.name !== 'string') return undefined;
    const name = toCharacterName(value.name);
    const gender = GENDERS.find((one) => one === value.gender);
    const { class: kind, body } = value;
    if (name === undefined || !gender || !isName(kind) || !isName(body)) return undefined;
    return { name, class: kind, body, gender };
}

/** A copy with nothing but the slots. Whether someone can have those skills is up to the game. */
function toSkillChoice(value: unknown): SkillChoice | undefined {
    if (!isRecord(value)) return undefined;
    const filled = OPEN_SLOTS.filter((slot) => Object.hasOwn(value, slot));
    if (!filled.every((slot) => isName(value[slot]))) return undefined;
    return Object.fromEntries(filled.map((slot) => [slot, value[slot]]));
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
    if (type === 'take' || type === 'equip' || type === 'move')
        return isCount(value.item) ? { type, item: value.item } : undefined;
    if (type === 'wear' || type === 'unequip')
        return isName(value.slot) ? { type, slot: value.slot } : undefined;
    if (type === 'drop') {
        const { towards } = value;
        return isVec2(towards) ? { type, towards: { x: towards.x, y: towards.y } } : undefined;
    }
    if (type === 'stow') return { type };
    if (type === 'handIn') return isCount(value.item) ? { type, item: value.item } : undefined;
    if (type === 'sellTo') {
        const { item, buyer } = value;
        return isCount(item) && isCount(buyer) ? { type, item, buyer } : undefined;
    }
    if (type === 'craft') {
        const { tool, item, affix } = value;
        if (!isCount(tool) || !isCount(item) || (affix !== null && !isName(affix)))
            return undefined;
        return { type, tool, item, affix };
    }
    if (type === 'sell' || type === 'buy') {
        const { item, shop } = value;
        if (!isCount(item) || !isName(shop)) return undefined;
        if (type === 'sell') return { type, item, shop };
        if (value.to === 'bag') return { type, item, shop, to: 'bag' };
        const isByHand = isRecord(value.to) && ['put', 'wear'].includes(value.to.type as string);
        const to = isByHand ? toItemAction(value.to) : undefined;
        return to?.type === 'put' || to?.type === 'wear' ? { type, item, shop, to } : undefined;
    }
    if (type !== 'put' || !isRecord(value.spot)) return undefined;
    const { into } = value;
    if (into !== 'bag' && into !== 'locker') return undefined;
    const { x, y, turns } = value.spot;
    if (!Number.isInteger(x) || !Number.isInteger(y)) return undefined;
    if (turns !== 0 && turns !== 1 && turns !== 2 && turns !== 3) return undefined;
    return { type, into, spot: { x: x as number, y: y as number, turns } };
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
