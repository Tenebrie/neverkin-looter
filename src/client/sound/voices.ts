import type { CueDef, Importance } from './cues.ts';
import { IMPORTANCE } from './cues.ts';

/** Within this many seconds, several of a cue are one that is a little louder. */
const MERGE_SECONDS = 0.03;
/** How much louder it gets each time their number doubles, and at most, in dB. */
const MERGE = { perDoubling: 1.5, most: 4 };
/** How much brighter or duller each is at most, in dB for each semitone of its cue. */
const TONE_PER_SEMITONE = 1.5;
/** How different two in a row are at least, as a part of all that they may differ by. */
const APART = 0.25;
/** How many sounds can be heard at once, of all cues together. */
const MAX_VOICES = 24;
/** Quieter than this isn't worth a voice, in dB. */
const AUDIBLE = -40;
/** Up to this distance, in world units, everything is as loud as it is. Then it halves as that doubles. */
const NEAR = 6;
/** Further away than this, nothing is heard. */
const EARSHOT = 30;

/** Air takes the highs of what is further away: this many Hz are left up close, and half as many at twice `NEAR`. */
const CLEAR = 18_000;
/** The room carries further than the sound itself: it fades by this part of what that does. */
const ROOM_FADE = 0.4;

/** Above how many Hz something at a distance is hardly heard. Undefined if it is close. */
export const getClarity = (distance: number): number | undefined =>
    distance > NEAR ? (CLEAR * NEAR) / distance : undefined;

/** How much more of the room is heard with something at a distance than up close, in dB. */
export const getRoomBoost = (distance: number): number =>
    (ROOM_FADE - 1) * Math.min(0, fadeByDistance(Math.min(distance, EARSHOT)));

/** How much quieter something is at a distance, in dB. */
export function fadeByDistance(distance: number): number {
    if (distance > EARSHOT) return -Infinity;
    return Math.min(0, 20 * Math.log10(NEAR / distance));
}

/** A cue that something set off. */
export interface CueCall<Name extends string> {
    cue: Name;
    importance: Importance;
    /** How much quieter it is where we are, in dB. */
    fade: number;
    /** How far away it is, in world units. It gets duller, and more of the room around it is heard. */
    distance?: number;
    /** Where it is, from -1 on the left to 1 on the right. */
    pan: number;
    /** How much higher than usual it is, in semitones, for what has a tune. */
    note?: number | undefined;
    /** How much louder its highs are, in dB. */
    highs?: number | undefined;
    /** It leads up to something this many seconds from now, and ends with it. */
    lasts?: number | undefined;
    /** What it is about, by which it can be ended early, see `hush`. */
    about?: string | undefined;
}

/** How much slower or faster something may play to end on time. More would change what it sounds like. */
const STRETCH = { slowest: 0.85, fastest: 1.1 };

/**
 * How a sound of this many seconds ends right when it should. What stretching can't do, it waits at first if it is too
 * short, and leaves out its beginning if it is too long.
 */
function fitInto(seconds: number, rate: number, lasts: number | undefined) {
    if (lasts === undefined || lasts <= 0) return { rate, waits: 0, skips: 0 };
    const { slowest, fastest } = STRETCH;
    const fitting = Math.min(rate * fastest, Math.max(rate * slowest, seconds / lasts));
    const over = seconds / fitting - lasts;
    return { rate: fitting, waits: Math.max(0, -over), skips: Math.max(0, over) * fitting };
}

/** A sound that is playing. */
export interface Voice {
    readonly cue: string;
    readonly sound: string;
    readonly note: number;
    /** How fast it plays, which is also how high. */
    readonly rate: number;
    /** How much louder its highs are, in dB. Less than 0 is duller. */
    readonly tone: number;
    readonly pan: number;
    /** See `CueCall.distance`. */
    readonly distance: number;
    /** Whether it stays as loud as it is while others are ducked. */
    readonly isInFront: boolean;
    importance: Importance;
    /** In dB. */
    loudness: number;
    /** How much later than `startedAt` it is heard, and how much of its beginning is left out, in seconds. */
    readonly waits: number;
    readonly skips: number;
    /** How many this one stands for. */
    count: number;
    /** What each of those is about, if it can be ended early. */
    about: readonly string[];
    readonly startedAt: number;
    readonly endsAt: number;
}

/** What makes sounds heard, such as the browser's audio. */
export interface Speaker {
    /** How long a sound is. Undefined if it can't be played, or not yet. */
    getSeconds(sound: string): number | undefined;
    start(voice: Voice): void;
    /** Its loudness has changed. */
    change(voice: Voice): void;
    stop(voice: Voice): void;
    /** Makes everything that isn't in front quieter for a moment. */
    duck(by: number, seconds: number): void;
}

/**
 * Decides which sounds are heard: which candidate of a cue, how loud and how high, and what gives way
 * when there is too much at once. Times are in seconds.
 */
export function createVoices<Name extends string>(
    cues: Readonly<Record<Name, CueDef<Name>>>,
    speaker: Speaker,
    isOut: (sound: string) => boolean,
    random: () => number = Math.random,
) {
    let playing: Voice[] = [];
    /** What plays on its own, see `playAlone`. */
    let alone: Voice | undefined;
    /** The candidates that each cue has yet to play, before any comes again. */
    const waiting = new Map<Name, readonly string[]>();
    const lastPlayed = new Map<Name, string>();
    /** What each cue last got from `vary`, from -1 to 1. */
    const lastVaried = new Map<string, number>();

    /** From -most to most. Never close to the last, as chance alone often gives almost the same again. */
    const vary = (cue: Name, what: 'pitch' | 'tone' | 'loudness', most: number): number => {
        const key = `${cue} ${what}`;
        const last = lastVaried.get(key);
        const next =
            last === undefined
                ? random() * 2 - 1
                : // Around a circle, on which the closest quarters to both sides are left out.
                  ((last + 1 + 2 * (APART + random() * (1 - 2 * APART))) % 2) - 1;
        lastVaried.set(key, next);
        return next * most;
    };

    /** One of the candidates that can be heard, in an order that is shuffled each time all have played. */
    const takeSound = (cue: Name): string | undefined => {
        const audible = cues[cue].candidates.filter(
            (sound) => !isOut(sound) && speaker.getSeconds(sound) !== undefined,
        );
        const left = audible.filter((sound) => waiting.get(cue)?.includes(sound));
        // The last of one round doesn't also begin the next.
        const fresh = audible.filter((sound) => sound !== lastPlayed.get(cue));
        const from = [left, fresh, audible].find(({ length }) => length > 0) ?? [];
        const sound = from[Math.floor(random() * from.length)];
        if (sound === undefined) return undefined;
        const rest = left.length > 0 ? left : audible;
        waiting.set(
            cue,
            rest.filter((other) => other !== sound),
        );
        lastPlayed.set(cue, sound);
        return sound;
    };

    const isLess = (a: Importance, b: Importance) => IMPORTANCE[a] < IMPORTANCE[b];

    /** Makes room for one more among these, unless all of them matter more. */
    const makeRoom = (among: readonly Voice[], most: number, importance: Importance): boolean => {
        if (among.length < most) return true;
        // The oldest of the least important.
        const victim = among.reduce((least, voice) =>
            isLess(voice.importance, least.importance) ? voice : least,
        );
        if (isLess(importance, victim.importance)) return false;
        speaker.stop(victim);
        playing = playing.filter((voice) => voice !== victim);
        return true;
    };

    const play = (
        {
            cue,
            importance,
            fade,
            distance = 0,
            pan,
            note = 0,
            highs = 0,
            lasts,
            about,
        }: CueCall<Name>,
        now: number,
        extra: number,
        isInFront: boolean,
    ): Voice | undefined => {
        const def = cues[cue];
        const loudness = IMPORTANCE[importance] + def.loudness + fade + extra;
        if (loudness < AUDIBLE) return undefined;
        const last = playing.findLast((voice) => voice.cue === cue && voice.note === note);
        const since = last ? now - last.startedAt : Infinity;
        if (last && since < MERGE_SECONDS) {
            const boost = (count: number) =>
                Math.min(MERGE.most, MERGE.perDoubling * Math.log2(count));
            const alone = last.loudness - boost(last.count);
            last.count++;
            last.about = about === undefined ? last.about : [...last.about, about];
            last.loudness = Math.max(alone, loudness) + boost(last.count);
            if (isLess(last.importance, importance)) last.importance = importance;
            speaker.change(last);
            return last;
        }
        const { spacing = 0 } = def;
        if (last && since < spacing && !isLess(last.importance, importance)) return undefined;
        const sound = takeSound(cue);
        const seconds = sound === undefined ? undefined : speaker.getSeconds(sound);
        if (sound === undefined || seconds === undefined) return undefined;
        const others = playing.filter((voice) => voice.cue === cue);
        if (!makeRoom(others, def.voices, importance)) return undefined;
        if (!makeRoom(playing, MAX_VOICES, importance)) return undefined;
        const varied = 2 ** ((note + vary(cue, 'pitch', def.pitch)) / 12);
        const { rate, waits, skips } = fitInto(seconds, varied, lasts);
        const voice: Voice = {
            ...{ cue, sound, note, rate, pan, isInFront, importance, count: 1, startedAt: now },
            ...{ waits, skips, distance },
            about: about === undefined ? [] : [about],
            tone: highs + vary(cue, 'tone', def.pitch * TONE_PER_SEMITONE),
            loudness: loudness + vary(cue, 'loudness', def.variation),
            endsAt: now + waits + (seconds - skips) / rate,
        };
        playing.push(voice);
        speaker.start(voice);
        return voice;
    };

    return {
        /**
         * Plays one sound of a cue just as it is, without its layers, also one that is out. It takes no
         * turn and gives way to nothing, but ends the last that played like this.
         */
        playAlone(cue: Name, sound: string, now: number): void {
            const seconds = speaker.getSeconds(sound);
            if (seconds === undefined) return;
            if (alone) speaker.stop(alone);
            alone = {
                ...{
                    cue,
                    sound,
                    note: 0,
                    rate: 1,
                    tone: 0,
                    pan: 0,
                    distance: 0,
                    isInFront: true,
                    importance: 'own',
                    count: 1,
                    about: [],
                    waits: 0,
                    skips: 0,
                },
                ...{ loudness: IMPORTANCE.own + cues[cue].loudness },
                ...{ startedAt: now, endsAt: now + seconds },
            };
            speaker.start(alone);
        },

        /**
         * Plays everything that was set off at one moment, and returns what is heard of it, with their
         * layers. What ducks others comes first, so that its layers aren't merged into theirs.
         */
        play(calls: readonly CueCall<Name>[], now: number): Voice[] {
            if (calls.length === 0) return [];
            playing = playing.filter(({ endsAt }) => endsAt > now);
            const heard: Voice[] = [];
            const isDucking = ({ cue, importance }: CueCall<Name>) =>
                cues[cue].ducks !== undefined && !isLess(importance, 'own');
            const ordered = [...calls].sort(
                (a, b) => Number(isDucking(b)) - Number(isDucking(a)) || b.fade - a.fade,
            );
            for (const call of ordered) {
                const { layers = [], ducks } = cues[call.cue];
                const isInFront = isDucking(call);
                const voice = play(call, now, 0, isInFront);
                if (!voice) continue;
                if (ducks && isInFront) speaker.duck(ducks.by, ducks.seconds);
                for (const { cue, loudness } of layers) {
                    const layer = play({ ...call, cue }, now, loudness, isInFront);
                    if (layer) heard.push(layer);
                }
                // Last, as it is what one hears first.
                heard.push(voice);
            }
            return heard;
        },

        /** Ends what leads up to something that doesn't come any more, unless it also stands for others that do. */
        hush(about: string): void {
            for (const voice of playing) {
                if (!voice.about.includes(about)) continue;
                voice.about = voice.about.filter((one) => one !== about);
                if (voice.about.length > 0) continue;
                speaker.stop(voice);
                playing = playing.filter((one) => one !== voice);
            }
        },
    };
}
