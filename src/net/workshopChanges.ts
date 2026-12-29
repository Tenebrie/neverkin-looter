import type { AffixDef } from '../sim/affixes.ts';
import type { DamageType } from '../sim/stats.ts';
import { DAMAGE_TYPES } from '../sim/stats.ts';
import {
    isCount,
    isName,
    isNumber,
    isRecord,
    isText,
    MAX_NAME,
    parseRequest,
    toAll,
} from './messageChecks.ts';
import type { PageReport } from './pageReport.ts';
import { toPageReport } from './pageReport.ts';

// What the item workshop asks for, see `src/workshop`: changes to items, affixes, tags and keywords, as
// data. It sends them to the server, which keeps them for whoever changes the code.

/** What can be changed, each by its key in `Content.items`, `affixes`, `itemTags` or `glossary`. */
export const SUBJECT_TYPES = ['item', 'affix', 'tag', 'keyword'] as const;

/** What a change is about. */
export interface Subject {
    type: (typeof SUBJECT_TYPES)[number];
    id: string;
}

/** An outfit as a whole, by its name in `src/content/allOutfits.ts`. */
export interface OutfitSubject {
    type: 'outfit';
    id: string;
}

/** Anything that a note can be pinned to. A place is what items are worn on, as in `ItemDef.wornOn`. */
export type NoteSubject = Subject | { type: 'place'; id: string } | OutfitSubject;

/** The implicit of a piece of an outfit: how many pieces it needs, its own included, and its lines as players read them. */
export interface ImplicitWords {
    pieces: number;
    text: string;
}

/** As `AffixDef.tiers`. */
export interface TierValue {
    level: number;
    min: number;
    max: number;
}

/** As `ItemDef.dropLevels`. */
export interface LevelsValue {
    from: number;
    to?: number;
}

export type RollsOnValue = AffixDef['rollsOn'];
export type AltersValue = NonNullable<AffixDef['alters']>;

/** What a field holds, or null if the definition doesn't have it. */
export type FieldValue =
    | string
    | number
    | boolean
    | readonly string[]
    | readonly TierValue[]
    | LevelsValue
    | RollsOnValue
    | AltersValue
    | null;

/** Fields by their path in the definition, such as `image.alt`. */
export type Fields = Readonly<Record<string, FieldValue>>;

/** Looks at a drawing that the image model made: what to do with it, or nothing but a comment. */
export type DrawingVerdict = 'choose' | 'reject' | 'comment';

export type Change =
    /** Plain data in a definition. */
    | { type: 'field'; about: Subject; field: string; from: FieldValue; to: FieldValue }
    /**
     * A line of an affix as tooltips show it, which code makes from its value. `from` is what it says
     * for this value, at this item level, and `text` what it should say, as in `add`. An empty `text`
     * removes the line.
     */
    | { type: 'text'; about: Subject; from: string; text: string; value: number; level: number }
    /**
     * Something new, with what it should do in words. An item starts as a copy of `like`, without what
     * makes that unique, and an affix that is a copy says whose. An affix without a name leaves that to
     * whoever builds it, and one without a family is one of its own. `text` is an affix's lines, with
     * marks for what goes with its value, see `lineTemplate.ts`.
     */
    | { type: 'add'; about: Subject; like?: string; fields: Fields; text?: string; does: string }
    | { type: 'remove'; about: Subject }
    /**
     * The implicit of one piece of an outfit, or null where it has none. Code makes it, so this only says what is wanted. `on` is
     * the piece as a key into `Content.items`, or null while that is open.
     */
    | {
          type: 'implicit';
          about: OutfitSubject;
          on: string | null;
          from: ImplicitWords | null;
          to: ImplicitWords | null;
      }
    | { type: 'note'; about: NoteSubject; note: string }
    /** Asks for a picture, or for another one. */
    | { type: 'picture'; about: Subject; note: string }
    /** About one that was drawn, by its run in `logs/images` and its file there. */
    | {
          type: 'drawing';
          about: Subject;
          run: string;
          file: string;
          verdict: DrawingVerdict;
          note: string;
      };

/** One picture that the image model drew of an item. */
export interface Drawing {
    run: string;
    file: string;
    style: string;
    seed: number;
}

/** A change in the draft, and the folder that it was sent in, once it was. */
export interface DraftEntry {
    change: Change;
    sentIn?: string;
}

/** A problem with the workshop itself, reported as those in the game are. */
export type WorkshopReport = PageReport<DraftEntry>;

/** What the workshop asks the server. It answers each with the same `id`. */
export type WorkshopRequest =
    | { type: 'send'; id: number; note: string; changes: readonly Change[] }
    | ({ type: 'report'; id: number } & WorkshopReport)
    | { type: 'listDrawings'; id: number; item: string }
    | { type: 'getDrawing'; id: number; run: string; file: string };

/** What it answers, by what was asked. */
export interface WorkshopAnswers {
    /** The folder they are kept in, or null if they couldn't be kept. */
    send: { name: string | null };
    /** The same. */
    report: { name: string | null };
    listDrawings: { drawings: readonly Drawing[] };
    /** A data URL, or null if there is no such drawing. */
    getDrawing: { image: string | null };
}

/** Where the server takes these requests, beside those of players. */
export const WORKSHOP_PATH = '/workshop';

const [MAX_CHANGES, MAX_LIST] = [2000, 200];

/** A name of a file or folder, never one that leads elsewhere. */
export const isFileName = (value: unknown): value is string =>
    typeof value === 'string' && value.length <= 2 * MAX_NAME && /^\w[\w.-]*$/.test(value);

const isListOf =
    <T>(isOne: (value: unknown) => value is T) =>
    (value: unknown): value is T[] =>
        Array.isArray(value) && value.length <= MAX_LIST && value.every(isOne);
const isTier = (value: unknown): value is TierValue =>
    isRecord(value) &&
    Object.keys(value).length === 3 &&
    [value.level, value.min, value.max].every(isNumber);
const isLevels = (value: unknown): value is LevelsValue =>
    isRecord(value) &&
    Object.keys(value).every((key) => key === 'from' || key === 'to') &&
    isCount(value.from) &&
    (!('to' in value) || (isCount(value.to) && value.to >= value.from));
const isRollsOn = (value: unknown): value is RollsOnValue =>
    isRecord(value) &&
    Object.keys(value).length <= MAX_LIST &&
    Object.entries(value).every(
        ([slot, rule]) =>
            isName(slot) &&
            (rule === 'any' || (Array.isArray(rule) && rule.length > 0 && isListOf(isName)(rule))),
    );
const isDamageType = (value: unknown): value is DamageType =>
    DAMAGE_TYPES.some((type) => type === value);
const isAlters = (value: unknown): value is AltersValue =>
    isRecord(value) &&
    Object.keys(value).length > 0 &&
    Object.entries(value).every(([key, one]) =>
        key === 'tags'
            ? isListOf(isName)(one) && one.length > 0
            : key === 'weakType' && isDamageType(one),
    );
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isKind = (value: unknown): value is 'prefix' | 'suffix' =>
    value === 'prefix' || value === 'suffix';

type Check = (value: unknown) => boolean;

/** Every field that can be edited, with what it may hold besides null. */
const FIELDS: Readonly<Record<Subject['type'], ReadonlyMap<string, Check>>> = {
    item: new Map<string, Check>([
        ['name', isText],
        ['effect', isText],
        ['flavor', isText],
        ['image.alt', isText],
        ['drop', isNumber],
        ['dropLevels', isLevels],
        ['tags', isListOf(isName)],
        ['weapon.damage.min', isNumber],
        ['weapon.damage.max', isNumber],
        ['weapon.speed', isNumber],
    ]),
    affix: new Map<string, Check>([
        ['name', isText],
        ['kind', isKind],
        ['family', isText],
        ['rollsOn', isRollsOn],
        ['tiers', isListOf(isTier)],
        ['guaranteed', isBoolean],
        ['grows', isBoolean],
        ['shelved', isBoolean],
        ['alters', isAlters],
    ]),
    tag: new Map<string, Check>([
        ['name', isText],
        ['description', isText],
    ]),
    keyword: new Map<string, Check>([
        ['name', isText],
        ['description', isText],
        ['onlyWhereMarked', isBoolean],
        ['isPlainWord', isBoolean],
    ]),
};

/** Fields that a definition can't do without, so that they are never null. */
const REQUIRED: ReadonlySet<string> = new Set([
    'name',
    'kind',
    'family',
    'rollsOn',
    'tiers',
    'description',
    'weapon.damage.min',
    'weapon.damage.max',
]);

/** What an item's base adds, each as a field of its own. */
export const STATS_FIELD = 'stats.';

function getFieldCheck(type: Subject['type'], field: string): Check | undefined {
    const isStat = type === 'item' && field.startsWith(STATS_FIELD);
    if (isStat) return isName(field.slice(STATS_FIELD.length)) ? isNumber : undefined;
    return FIELDS[type].get(field);
}

function isField(type: Subject['type'], field: unknown, value: unknown): value is FieldValue {
    if (typeof field !== 'string') return false;
    const check = getFieldCheck(type, field);
    return check !== undefined && (value === null ? !REQUIRED.has(field) : check(value));
}

function toSubject(value: unknown): Subject | undefined {
    if (!isRecord(value) || !isName(value.id)) return undefined;
    const type = SUBJECT_TYPES.find((one) => one === value.type);
    return type && { type, id: value.id };
}

/** What only notes and implicits are about. */
function toOtherSubject(value: unknown): Exclude<NoteSubject, Subject> | undefined {
    if (!isRecord(value) || !isName(value.id)) return undefined;
    const { type, id } = value;
    return type === 'place' || type === 'outfit' ? { type, id } : undefined;
}

function toImplicitWords(value: unknown): ImplicitWords | null | undefined {
    if (value === null) return null;
    if (!isRecord(value)) return undefined;
    const { pieces, text } = value;
    return isCount(pieces) && pieces >= 1 && isText(text) ? { pieces, text } : undefined;
}

/** A copy with nothing but what belongs in it, or undefined for anything malformed. */
export function toChange(value: unknown): Change | undefined {
    if (!isRecord(value)) return undefined;
    const { type, note } = value;
    const about = toSubject(value.about);
    if (type === 'note' && isText(note)) {
        if (about) return { type, about, note };
        const other = toOtherSubject(value.about);
        return other && { type, about: other, note };
    }
    if (type === 'implicit') {
        const outfit = toOtherSubject(value.about);
        const { on } = value;
        const [from, to] = [toImplicitWords(value.from), toImplicitWords(value.to)];
        if (outfit?.type !== 'outfit' || from === undefined || to === undefined) return undefined;
        return on === null || isName(on) ? { type, about: outfit, on, from, to } : undefined;
    }
    if (!about) return undefined;
    if (type === 'field') {
        const { field, from, to } = value;
        if (!isField(about.type, field, from) || !isField(about.type, field, to)) return undefined;
        return { type, about, field: field as string, from, to };
    }
    if (type === 'text' && about.type === 'affix') {
        const { from, text, value: rolled, level } = value;
        if (!isText(from) || !isText(text) || !isNumber(rolled) || !isCount(level))
            return undefined;
        return { type, about, from, text, value: rolled, level };
    }
    if (type === 'add') {
        const { like, fields, text, does } = value;
        if (!isRecord(fields) || !isText(does)) return undefined;
        const entries = Object.entries(fields);
        if (!entries.every(([field, one]) => isField(about.type, field, one))) return undefined;
        // Only an item always is a copy of another, and only an affix has lines of its own.
        const change = {
            type,
            about,
            fields: Object.fromEntries(entries) as Fields,
            does,
        } as const;
        if (about.type === 'item') return isName(like) ? { ...change, like } : undefined;
        if (about.type !== 'affix') return change;
        if (!isText(text) || (like !== undefined && !isName(like))) return undefined;
        return { ...change, ...(like !== undefined && { like }), text };
    }
    if (type === 'remove') return { type, about };
    if (about.type !== 'item' || !isText(note)) return undefined;
    if (type === 'picture') return { type, about, note };
    if (type === 'drawing') {
        const { run, file, verdict } = value;
        if (!isFileName(run) || !isFileName(file)) return undefined;
        if (verdict !== 'choose' && verdict !== 'reject' && verdict !== 'comment') return undefined;
        return { type, about, run, file, verdict, note };
    }
    return undefined;
}

function toDraftEntry(value: unknown): DraftEntry | undefined {
    if (!isRecord(value)) return undefined;
    const { sentIn } = value;
    const change = toChange(value.change);
    if (!change || (sentIn !== undefined && !isText(sentIn))) return undefined;
    return { change, ...(sentIn !== undefined && { sentIn }) };
}

/** Returns undefined for anything malformed, as anyone could send it. */
export function parseWorkshopRequest(data: unknown): WorkshopRequest | undefined {
    const request = parseRequest(data);
    if (!request) return undefined;
    const { type, id } = request;
    if (type === 'listDrawings' && isName(request.item)) return { type, id, item: request.item };
    if (type === 'getDrawing' && isFileName(request.run) && isFileName(request.file))
        return { type, id, run: request.run, file: request.file };
    if (type === 'report') {
        const report = toPageReport(request, toDraftEntry);
        return report && { type, id, ...report };
    }
    if (type !== 'send' || !isText(request.note)) return undefined;
    // All or nothing, as what is left out would never be missed.
    const changes = toAll(request.changes, MAX_CHANGES, toChange);
    if (!changes || changes.length === 0) return undefined;
    return { type, id, note: request.note, changes };
}
