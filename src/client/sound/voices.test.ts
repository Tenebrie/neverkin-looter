import { beforeEach, describe, expect, it } from 'vitest';
import { createRng, getNextFloat } from '../../sim/rng.ts';
import type { CueDef, Importance } from './cues.ts';
import type { CueCall, Speaker, Voice } from './voices.ts';
import { createVoices, fadeByDistance, getClarity, getRoomBoost } from './voices.ts';

type Name = 'steps' | 'hit' | 'critical' | 'thump' | 'warning' | 'crowd';
const plain = { loudness: 0, pitch: 0, variation: 0, voices: 2 };
const cues: Record<Name, CueDef<Name>> = {
    steps: { ...plain, candidates: ['a', 'b', 'c'], pitch: 3, variation: 2 },
    hit: {
        ...plain,
        candidates: ['hit-a', 'hit-b', 'hit-c'],
        loudness: -2,
        layers: [{ cue: 'thump', loudness: -9 }],
    },
    critical: {
        ...plain,
        candidates: ['critical-a'],
        layers: [{ cue: 'thump', loudness: 0 }],
        ducks: { by: -6, seconds: 0.1 },
    },
    thump: { ...plain, candidates: ['thump-a'], voices: 9 },
    warning: { ...plain, candidates: ['warning-a'], spacing: 0.5 },
    crowd: { ...plain, candidates: ['crowd-a'], voices: 99 },
};

/** Everything that was started and not stopped, also what has ended by itself since. */
let playing: Set<Voice>;
let ducked: number;
let out: Set<string>;
let missing: Set<string>;
let voices: ReturnType<typeof createVoices<Name>>;

beforeEach(() => {
    [playing, ducked, out, missing] = [new Set(), 0, new Set(), new Set()];
    const speaker: Speaker = {
        getSeconds: (sound) => (missing.has(sound) ? undefined : 1),
        start: (voice) => void playing.add(voice),
        change: () => {},
        stop: (voice) => void playing.delete(voice),
        duck: () => void ducked++,
    };
    voices = createVoices(
        cues,
        speaker,
        (sound) => out.has(sound),
        () => 0.5,
    );
});

const call = (cue: Name, importance: Importance = 'own', fade = 0): CueCall<Name> => ({
    ...{ cue, importance, fade, pan: 0 },
});
const playingOf = (cue: Name) => [...playing].filter((voice) => voice.cue === cue);
/** What is heard of one hit, without the layer below it. */
const hitAt = (time: number) =>
    voices.play([call('hit')], time).flatMap(({ cue, sound }) => (cue === 'hit' ? sound : []));

describe('a sound on its own', () => {
    it('plays as it is, also if it is out, and takes no turn', () => {
        out.add('hit-b');
        voices.playAlone('hit', 'hit-b', 0);
        expect([...playing]).toMatchObject([{ sound: 'hit-b', rate: 1, pan: 0, loudness: -6 }]);
        expect(hitAt(0)).toHaveLength(1);
    });

    it('ends the last one, and nothing else', () => {
        hitAt(0);
        voices.playAlone('hit', 'hit-c', 0);
        voices.playAlone('thump', 'thump-a', 0.1);
        expect([...playing].map(({ sound }) => sound)).toMatchObject(
            [/^hit/, 'thump-a', 'thump-a'].map((sound) => expect.stringMatching(sound) as string),
        );
    });

    it('is silent if it is not there', () => {
        missing.add('hit-b');
        voices.playAlone('hit', 'hit-b', 0);
        expect(playing.size).toBe(0);
    });
});

describe('candidates', () => {
    /** Many steps, one after another, with real chance. */
    const walk = () => {
        const speaker: Speaker = {
            ...{ getSeconds: () => 0.2, start() {}, change() {}, stop() {}, duck() {} },
        };
        const rng = createRng(7);
        const random = () => getNextFloat(rng);
        const walker = createVoices(cues, speaker, () => false, random);
        return Array.from({ length: 300 }, (_, index) =>
            walker.play([call('steps')], index),
        ).flat();
    };

    it('all play before any comes again, in another order each time', () => {
        const sounds = walk().map(({ sound }) => sound);
        const rounds = new Set<string>();
        for (let index = 0; index < sounds.length; index += 3) {
            const round = sounds.slice(index, index + 3);
            expect(new Set(round).size).toBe(3);
            rounds.add(round.join());
        }
        expect(rounds.size).toBe(6);
        for (const [index, sound] of sounds.entries()) expect(sound).not.toBe(sounds[index + 1]);
    });

    it('never sound almost the same twice in a row, and stay within what the cue allows', () => {
        const heard = walk().map(({ rate, tone, loudness }) => ({
            pitch: 12 * Math.log2(rate),
            ...{ tone, loudness: loudness + 4 },
        }));
        for (const [what, most] of [
            ['pitch', 3],
            ['tone', 4.5],
            ['loudness', 2],
        ] as const)
            for (const [index, one] of heard.entries()) {
                expect(Math.abs(one[what])).toBeLessThanOrEqual(most + 1e-9);
                const last = heard[index - 1];
                if (last) expect(Math.abs(one[what] - last[what])).toBeGreaterThan(most * 0.49);
            }
    });

    it('are left out once voted out or missing, until the cue is silent with its layers', () => {
        out.add('hit-a');
        missing.add('hit-c');
        expect([0, 2].flatMap(hitAt)).toEqual(['hit-b', 'hit-b']);
        out.add('hit-b');
        playing.clear();
        expect(voices.play([call('hit')], 4)).toEqual([]);
        expect(playing.size).toBe(0);
    });
});

describe('loudness', () => {
    it('follows what matters: danger, our own, friends, and the rest', () => {
        const all = (['danger', 'own', 'friend', 'rest'] as const).map(
            (importance, index) =>
                voices.play([call('warning', importance)], index * 2)[0]?.loudness ?? NaN,
        );
        expect(all).toEqual([...all].sort((a, b) => b - a));
        expect(new Set(all).size).toBe(4);
    });

    it('falls with distance, until nothing is heard', () => {
        expect(fadeByDistance(0)).toBe(0);
        expect(fadeByDistance(4)).toBe(0);
        expect(fadeByDistance(12)).toBeCloseTo(-6, 1);
        expect(fadeByDistance(24)).toBeCloseTo(-12, 1);
        expect(fadeByDistance(31)).toBe(-Infinity);
        expect(voices.play([call('hit', 'rest', -40)], 0)).toEqual([]);
    });

    it('has a quiet thump under a hit and a full one under a critical hit', () => {
        const compareThump = (cue: Name, time: number) => {
            const [thump, main] = voices.play([call(cue)], time);
            expect([thump?.cue, main?.cue]).toEqual(['thump', cue]);
            return (thump?.loudness ?? NaN) - (main?.loudness ?? NaN);
        };
        expect(compareThump('hit', 0)).toBe(-7);
        expect(compareThump('critical', 2)).toBe(0);
    });
});

describe('several at once', () => {
    it('are one that is a little louder, up to a limit', () => {
        const loudnessOf = (count: number, time: number) => {
            const calls = Array.from({ length: count }, () => call('hit'));
            voices.play(calls, time);
            const hits = playingOf('hit').filter(({ startedAt }) => startedAt === time);
            expect(hits).toHaveLength(1);
            return hits[0]?.loudness ?? NaN;
        };
        const alone = loudnessOf(1, 0);
        expect(loudnessOf(2, 2) - alone).toBeCloseTo(1.5);
        expect(loudnessOf(4, 4) - alone).toBeCloseTo(3);
        expect(loudnessOf(80, 6) - alone).toBeCloseTo(4);
    });

    it('merge over a few milliseconds, and no longer', () => {
        voices.play([call('hit')], 0);
        voices.play([call('hit')], 0.02);
        expect(playingOf('hit')).toHaveLength(1);
        voices.play([call('hit')], 0.05);
        expect(playingOf('hit')).toHaveLength(2);
    });

    it('are as loud and important as the most important of them', () => {
        const [own] = voices.play([call('warning')], 0);
        const [merged] = voices.play([call('warning', 'rest')], 2);
        voices.play([call('warning')], 2.01);
        expect(merged?.importance).toBe('own');
        expect(merged?.loudness).toBeCloseTo((own?.loudness ?? NaN) + 1.5);
    });

    it('are spaced out if the cue says so, unless a later one matters more', () => {
        expect(voices.play([call('warning', 'rest')], 0)).toHaveLength(1);
        expect(voices.play([call('warning', 'rest')], 0.3)).toHaveLength(0);
        expect(voices.play([call('warning', 'danger')], 0.4)).toHaveLength(1);
        expect(voices.play([call('warning', 'danger')], 1)).toHaveLength(1);
    });
});

describe('what leads up to something', () => {
    const lead = (lasts: number, time: number) => {
        const [voice] = voices.play([{ ...call('warning', 'danger'), lasts }], time);
        if (!voice) throw new Error('Nothing was heard');
        return voice;
    };

    it('ends with it, however long its sound is', () => {
        for (const [index, lasts] of [0.6, 0.95, 1, 1.1, 1.6].entries()) {
            const time = index * 5;
            expect(lead(lasts, time).endsAt - time, `${lasts} s`).toBeCloseTo(lasts);
        }
    });

    it('is stretched only a little, and then waits or leaves out its beginning', () => {
        expect(lead(1.05, 0)).toMatchObject({ waits: 0, skips: 0 });
        expect(lead(0.6, 5).skips).toBeGreaterThan(0.3);
        expect(lead(1.6, 10).waits).toBeGreaterThan(0.3);
    });
});

it('go silent with the last thing that they are about', () => {
    const warn = (about: string, time: number) =>
        voices.play([{ ...call('warning', 'danger'), about }], time);
    warn('one', 0);
    warn('two', 0.01);
    expect(playingOf('warning')).toHaveLength(1);
    voices.hush('one');
    voices.hush('someone else');
    expect(playingOf('warning')).toHaveLength(1);
    voices.hush('two');
    expect(playingOf('warning')).toHaveLength(0);
});

describe('limits', () => {
    it('let the oldest of a cue give way', () => {
        for (const time of [0, 0.1, 0.2]) voices.play([call('hit')], time);
        expect(playingOf('hit').map(({ startedAt }) => startedAt)).toEqual([0.1, 0.2]);
    });

    it('keep what matters more', () => {
        for (const time of [0, 0.1]) voices.play([call('hit')], time);
        expect(voices.play([call('hit', 'rest')], 0.2)).toEqual([]);
        for (const [index, importance] of (['rest', 'own', 'own'] as const).entries())
            voices.play([call('critical', importance)], 0.3 + index / 10);
        expect(playingOf('critical').map(({ importance }) => importance)).toEqual(['own', 'own']);
    });

    it('hold for all cues together', () => {
        const last = 39 * 0.031;
        for (let index = 0; index < 40; index++)
            voices.play([call('crowd', 'rest')], index * 0.031);
        const countAt = (time: number) => [...playing].filter(({ endsAt }) => endsAt > time).length;
        expect(countAt(last)).toBe(24);
        expect(voices.play([call('warning', 'danger')], last + 0.01)).toHaveLength(1);
        expect(countAt(last + 0.01)).toBe(24);
    });

    it('leave room again once sounds have ended', () => {
        for (const time of [0, 0.1, 5]) voices.play([call('hit', 'danger')], time);
        expect(voices.play([call('hit', 'rest')], 5.1)).not.toEqual([]);
    });
});

it('ducks others for our own and for danger, whose layers stay in front', () => {
    voices.play([call('critical', 'friend')], 0);
    expect(ducked).toBe(0);
    playing.clear();
    voices.play([call('hit'), call('critical')], 2);
    expect(ducked).toBe(1);
    const inFront = [...playing].filter(({ isInFront }) => isInFront).map(({ cue }) => cue);
    expect(inFront.sort()).toEqual(['critical', 'thump']);
    expect(playingOf('hit')).toHaveLength(1);
});

it('dulls what is further away, and lets the room carry further than the sound', () => {
    expect(getClarity(5)).toBeUndefined();
    expect(getClarity(24)).toBeLessThan(getClarity(12) ?? 0);
    expect(getRoomBoost(5)).toBeCloseTo(0);
    expect(getRoomBoost(24)).toBeGreaterThan(getRoomBoost(12));
    // Still quieter than up close.
    expect(getRoomBoost(24) + fadeByDistance(24)).toBeLessThan(0);
});
