import type { CueDef, Importance } from './cues.ts';
import { getSoundName, IMPORTANCE } from './cues.ts';

/** Within this many seconds, several of a cue are one that is a little louder. */
const MERGE_SECONDS = 0.03;
/** How much louder it gets each time their number doubles, and at most, in dB. */
const MERGE = { perDoubling: 1.5, most: 4 };
/** How many sounds can be heard at once, of all cues together. */
const MAX_VOICES = 24;
/** Quieter than this isn't worth a voice, in dB. */
const AUDIBLE = -40;
/** Up to this distance, in world units, everything is as loud as it is. Then it halves as that doubles. */
const NEAR = 6;
/** Further away than this, nothing is heard. */
const EARSHOT = 30;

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
    /** Where it is, from -1 on the left to 1 on the right. */
    pan: number;
}

/** A sound that is playing. */
export interface Voice {
    readonly cue: string;
    readonly sound: string;
    /** How fast it plays, which is also how high. */
    readonly rate: number;
    readonly pan: number;
    /** Whether it stays as loud as it is while others are ducked. */
    readonly isInFront: boolean;
    importance: Importance;
    /** In dB. */
    loudness: number;
    /** How many this one stands for. */
    count: number;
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
    /** The candidate that each cue plays next. */
    const turns = new Map<Name, number>();

    /** From -most to most. */
    const vary = (most: number) => (random() * 2 - 1) * most;

    /** The next candidate that can be heard. */
    const takeSound = (cue: Name): string | undefined => {
        const { candidates } = cues[cue];
        const from = turns.get(cue) ?? 0;
        for (let step = 0; step < candidates.length; step++) {
            const index = (from + step) % candidates.length;
            const sound = getSoundName(cue, candidates[index] ?? '');
            if (isOut(sound) || speaker.getSeconds(sound) === undefined) continue;
            turns.set(cue, index + 1);
            return sound;
        }
        return undefined;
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
        { cue, importance, fade, pan }: CueCall<Name>,
        now: number,
        extra: number,
        isInFront: boolean,
    ): Voice | undefined => {
        const def = cues[cue];
        const loudness = IMPORTANCE[importance] + def.loudness + fade + extra;
        if (loudness < AUDIBLE) return undefined;
        const last = playing.findLast((voice) => voice.cue === cue);
        const since = last ? now - last.startedAt : Infinity;
        if (last && since < MERGE_SECONDS) {
            const boost = (count: number) =>
                Math.min(MERGE.most, MERGE.perDoubling * Math.log2(count));
            const alone = last.loudness - boost(last.count);
            last.count++;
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
        const rate = 2 ** (vary(def.pitch) / 12);
        const voice: Voice = {
            ...{ cue, sound, rate, pan, isInFront, importance, count: 1, startedAt: now },
            loudness: loudness + vary(def.variation),
            endsAt: now + seconds / rate,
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
                ...{ cue, sound, rate: 1, pan: 0, isInFront: true, importance: 'own', count: 1 },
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
    };
}
