import {
    isName,
    isNumber,
    isRecord,
    isText,
    MAX_NAME,
    parseRequest,
    toAll,
} from './messageChecks.ts';
import type { SoundOpinion } from './protocol.ts';
import { MAX_SOUND_COMMENT, toSoundOpinion } from './protocol.ts';

// What the page of the sound library asks for, see `src/soundLibrary`: changes to the cues of the game,
// as data. It sends them to the server, which keeps them for whoever changes the code.

/** What can be adjusted of a cue, as in `CueDef`, and how far. */
export const SOUND_SETTINGS = {
    loudness: { least: -30, most: 12, step: 0.5 },
    pitch: { least: 0, most: 12, step: 0.1 },
    variation: { least: 0, most: 12, step: 0.5 },
} as const;
export type SoundSetting = keyof typeof SOUND_SETTINGS;
export const SETTING_NAMES = Object.keys(SOUND_SETTINGS) as SoundSetting[];

/** What the user thinks of a spare sound, the best first (their own scale, 2026-12-29). `open` is no vote, but maybe a comment. */
export const PILE_DECISIONS = ['great', 'okay', 'open', 'meh', 'never'] as const;
export type PileDecision = (typeof PILE_DECISIONS)[number];
/** What browsers may still have from when there were only two. */
const EARLIER: Readonly<Record<string, PileDecision>> = { keep: 'okay', reject: 'never' };

export type SoundChange =
    | { type: 'setting'; cue: string; setting: SoundSetting; from: number; to: number }
    /** The cues that use a sound, by the name of its file, all of them before and after. */
    | { type: 'cues'; sound: string; from: readonly string[]; to: readonly string[] }
    /** What the user says about a sound on the pile, which was bought for this cue. The comment may be empty. */
    | { type: 'pile'; sound: string; cue: string; decision: PileDecision; comment: string };

/** What the user says about a spare sound. */
export type SpareVerdict = Extract<SoundChange, { type: 'pile' }>;

export type SoundRequest =
    /** Verdicts are kept by themselves, as votes are, and the last one about a sound counts. */
    | { type: 'judge'; id: number; verdicts: readonly SpareVerdict[] }
    | { type: 'send'; id: number; note: string; changes: readonly SoundChange[] }
    | ({ type: 'vote'; id: number; sound: string } & SoundOpinion);

/** What the server answers, by what was asked. */
export interface SoundAnswers {
    /** The folder they are kept in, or null if they couldn't be kept. */
    send: { name: string | null };
    vote: { isKept: true };
    judge: { isKept: boolean };
}

/** Where the server takes these requests, beside those of players. */
export const SOUNDS_PATH = '/sounds';

const [MAX_CHANGES, MAX_CUES] = [1000, 100];

const isSoundName = (value: unknown): value is string =>
    typeof value === 'string' &&
    value.length <= 2 * MAX_NAME &&
    /^[a-z][a-zA-Z]*-[a-zA-Z0-9]+$/.test(value);

const toCues = (value: unknown): string[] | undefined => {
    const cues = toAll(value, MAX_CUES, (one) => (isName(one) ? one : undefined));
    return cues && new Set(cues).size === cues.length ? cues : undefined;
};

/** A copy with nothing but what belongs in it, or undefined for anything malformed. */
export function toSoundChange(value: unknown): SoundChange | undefined {
    if (!isRecord(value)) return undefined;
    if (value.type === 'setting' && isName(value.cue)) {
        const { cue, from, to } = value;
        const setting = SETTING_NAMES.find((one) => one === value.setting);
        if (!setting || !isNumber(from) || !isNumber(to)) return undefined;
        const { least, most } = SOUND_SETTINGS[setting];
        return to < least || to > most ? undefined : { type: 'setting', cue, setting, from, to };
    }
    if (value.type === 'cues' && isSoundName(value.sound)) {
        const [from, to] = [toCues(value.from), toCues(value.to)];
        return from && to && { type: 'cues', sound: value.sound, from, to };
    }
    if (value.type === 'pile' && isSoundName(value.sound) && isName(value.cue)) {
        const { sound, cue, comment } = value;
        const said = value.decision;
        const decision =
            PILE_DECISIONS.find((one) => one === said) ??
            (typeof said === 'string' && Object.hasOwn(EARLIER, said) ? EARLIER[said] : undefined);
        if (!decision || !isText(comment) || comment.length > MAX_SOUND_COMMENT) return undefined;
        return { type: 'pile', sound, cue, decision, comment };
    }
    return undefined;
}

const toVerdict = (value: unknown): SpareVerdict | undefined => {
    const change = toSoundChange(value);
    return change?.type === 'pile' ? change : undefined;
};

/** Returns undefined for anything malformed, as anyone could send it. */
export function parseSoundRequest(data: unknown): SoundRequest | undefined {
    const request = parseRequest(data);
    if (!request) return undefined;
    const { type, id, note, sound } = request;
    if (type === 'vote' && isSoundName(sound)) {
        const opinion = toSoundOpinion(request);
        return opinion && { type, id, sound, ...opinion };
    }
    if (type === 'judge') {
        const verdicts = toAll(request.verdicts, MAX_CHANGES, toVerdict);
        return verdicts && verdicts.length > 0 ? { type, id, verdicts } : undefined;
    }
    if (type !== 'send' || !isText(note)) return undefined;
    // All or nothing, as what is left out would never be missed.
    const changes = toAll(request.changes, MAX_CHANGES, toSoundChange);
    return changes && changes.length > 0 ? { type, id, note, changes } : undefined;
}

/** With a real minus, as texts have. */
const format = (value: number) => `${value < 0 ? '−' : ''}${Math.abs(value)}`;

const SETTING_TEXTS: Readonly<
    Record<SoundSetting, { title: string; describe: (value: number) => string }>
> = {
    loudness: { title: 'Loudness', describe: (value) => `${format(value)} dB` },
    pitch: { title: 'Pitch', describe: (value) => `±${format(value)} semitones` },
    variation: { title: 'Variation', describe: (value) => `±${format(value)} dB` },
};

export const getSettingTitle = (setting: SoundSetting): string => SETTING_TEXTS[setting].title;
export const describeSetting = (setting: SoundSetting, value: number): string =>
    SETTING_TEXTS[setting].describe(value);

const DECISION_TEXTS: Readonly<Record<PileDecision, string>> = {
    great: 'great',
    okay: 'okay',
    open: 'no vote',
    meh: 'meh',
    never: 'never',
};

/** What a change is about, and what it changes, in words. */
export function describeSoundChange(change: SoundChange) {
    if (change.type === 'setting') {
        const { cue, setting, from, to } = change;
        const [before, after] = [from, to].map((value) => describeSetting(setting, value));
        return { about: cue, title: getSettingTitle(setting), before, after };
    }
    if (change.type === 'pile') {
        const { sound, cue, decision } = change;
        const comment = change.comment.trim();
        const after = `${DECISION_TEXTS[decision]}${comment && `: “${comment}”`}`;
        return { about: sound, title: `Spare for ${cue}`, before: 'on the pile', after };
    }
    const [before, after] = [change.from, change.to].map((cues) => cues.join(', ') || 'nothing');
    return { about: change.sound, title: 'Used for', before, after };
}
