import type { AffixDef } from '../sim/affixes.ts';
import type { DamageType } from '../sim/stats.ts';
import { DAMAGE_TYPES } from '../sim/stats.ts';
import { JPEG_DATA_URL } from './protocol.ts';

// What the item workshop asks for, see `src/workshop`: changes to items, affixes, tags and keywords, as
// data. It sends them to the server, which keeps them for whoever changes the code.

/** What can be changed, each by its key in `Content.items`, `affixes`, `itemTags` or `glossary`. */
export const SUBJECT_TYPES = ['item', 'affix', 'tag', 'keyword'] as const;

/** What a change is about. */
export interface Subject {
    type: (typeof SUBJECT_TYPES)[number];
    id: string;
}

/** Anything that a note can be pinned to. A place is what items are worn on, as in `ItemDef.wornOn`. */
export type NoteSubject = Subject | { type: 'place'; id: string };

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

/** An error on the page, as `collectPageErrors` keeps it. */
export interface ReportedError {
    at: string;
    message: string;
    times?: number;
    stack?: string;
}

/** A problem with the workshop itself, reported as those in the game are. */
export interface WorkshopReport {
    note: string;
    /** A JPEG data URL of the page, unless it couldn't be drawn, for which `captureError` has the reason. */
    image?: string;
    client: {
        /** With the view and what is chosen in it, see `Address`. */
        url: string;
        window: string;
        pixelRatio: number;
        browser: string;
        errors: readonly ReportedError[];
        captureError?: string;
    };
    draft: readonly DraftEntry[];
}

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

/** No text in a request is longer. */
export const MAX_TEXT = 4000;
const [MAX_NAME, MAX_CHANGES, MAX_LIST] = [64, 2000, 200];

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string =>
    typeof value === 'string' && value.length <= MAX_TEXT;
const isNumber = (value: unknown): value is number => Number.isFinite(value);
const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;
/** A name in content, never one that every object has a property by. */
const isName = (value: unknown): value is string =>
    typeof value === 'string' &&
    value.length <= MAX_NAME &&
    /^[a-z]\w*$/i.test(value) &&
    !(value in Object.prototype);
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

/** A copy with nothing but what belongs in it, or undefined for anything malformed. */
export function toChange(value: unknown): Change | undefined {
    if (!isRecord(value)) return undefined;
    const { type, note } = value;
    const about = toSubject(value.about);
    if (type === 'note' && isText(note)) {
        if (about) return { type, about, note };
        const place = isRecord(value.about) && value.about.type === 'place' && value.about.id;
        return isName(place) ? { type, about: { type: 'place', id: place }, note } : undefined;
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

/** A list with every entry made sure of, or undefined if any is malformed. */
function toAll<T>(value: unknown, most: number, toOne: (one: unknown) => T | undefined) {
    if (!Array.isArray(value) || value.length > most) return undefined;
    const all = value.map(toOne);
    return all.every((one) => one !== undefined) ? all : undefined;
}

function toDraftEntry(value: unknown): DraftEntry | undefined {
    if (!isRecord(value)) return undefined;
    const { sentIn } = value;
    const change = toChange(value.change);
    if (!change || (sentIn !== undefined && !isText(sentIn))) return undefined;
    return { change, ...(sentIn !== undefined && { sentIn }) };
}

function toReportedError(value: unknown): ReportedError | undefined {
    if (!isRecord(value)) return undefined;
    const { at, message, times, stack } = value;
    if (!isText(at) || !isText(message)) return undefined;
    if ((times !== undefined && !isCount(times)) || (stack !== undefined && !isText(stack)))
        return undefined;
    return { at, message, ...(times !== undefined && { times }), ...(stack && { stack }) };
}

function toWorkshopReport(value: Record<string, unknown>): WorkshopReport | undefined {
    const { note, image, client } = value;
    if (!isText(note) || !isRecord(client)) return undefined;
    if (image !== undefined && !(typeof image === 'string' && image.startsWith(JPEG_DATA_URL)))
        return undefined;
    const { url, window, pixelRatio, browser, captureError } = client;
    const errors = toAll(client.errors, MAX_LIST, toReportedError);
    const draft = toAll(value.draft, MAX_CHANGES, toDraftEntry);
    if (!errors || !draft || !isNumber(pixelRatio)) return undefined;
    if (!isText(url) || !isText(window) || !isText(browser)) return undefined;
    if (captureError !== undefined && !isText(captureError)) return undefined;
    return {
        ...{ note, draft },
        ...(image !== undefined && { image }),
        client: {
            ...{ url, window, pixelRatio, browser, errors },
            ...(captureError !== undefined && { captureError }),
        },
    };
}

/** Returns undefined for anything malformed, as anyone could send it. */
export function parseWorkshopRequest(data: unknown): WorkshopRequest | undefined {
    if (typeof data !== 'string') return undefined;
    let request: unknown;
    try {
        request = JSON.parse(data);
    } catch {
        return undefined;
    }
    if (!isRecord(request) || !isCount(request.id)) return undefined;
    const { type, id } = request;
    if (type === 'listDrawings' && isName(request.item)) return { type, id, item: request.item };
    if (type === 'getDrawing' && isFileName(request.run) && isFileName(request.file))
        return { type, id, run: request.run, file: request.file };
    if (type === 'report') {
        const report = toWorkshopReport(request);
        return report && { type, id, ...report };
    }
    if (type !== 'send' || !isText(request.note)) return undefined;
    // All or nothing, as what is left out would never be missed.
    const changes = toAll(request.changes, MAX_CHANGES, toChange);
    if (!changes || changes.length === 0) return undefined;
    return { type, id, note: request.note, changes };
}
