import type { Note, Song } from './song.ts';

// The song of the Fountain Diva, see section 6 of docs/lastSale.md: sweet and a little sad, as it was heard in malls. It
// stands in until there is a recorded one, and keeps to the same parts.

/** Fmaj7, G6, Em7, Am7. A phrase goes through all four. */
const CHORDS = [
    { root: 41, notes: [57, 60, 64, 65] },
    { root: 43, notes: [55, 59, 62, 64] },
    { root: 40, notes: [55, 59, 62, 64] },
    { root: 45, notes: [55, 60, 64, 69] },
] as const;

/** Beat, how long, and pitch, for each bar of a phrase. */
const MELODY: readonly (readonly (readonly [beat: number, lasts: number, pitch: number])[])[] = [
    [
        [0, 1.5, 69],
        [1.5, 0.5, 72],
        [2, 2, 76],
    ],
    [
        [0, 1.5, 74],
        [1.5, 0.5, 71],
        [2, 1.5, 67],
        [3.5, 0.5, 69],
    ],
    [
        [0, 1, 71],
        [1, 1, 74],
        [2, 1.5, 79],
        [3.5, 0.5, 76],
    ],
    [
        [0, 2.5, 76],
        [3, 0.5, 72],
        [3.5, 0.5, 71],
    ],
];

const getChord = (bar: number) => CHORDS[bar % CHORDS.length] ?? CHORDS[0];

const playPad = (bar: number, loud: number): Note[] =>
    getChord(bar).notes.map((pitch) => ({ instrument: 'pad', beat: 0, lasts: 4, pitch, loud }));

/** The low note, and the same an octave higher between the beats. */
const playBass = (bar: number, loud: number): Note[] =>
    Array.from({ length: 8 }, (_, half) => ({
        ...{ instrument: 'bass', beat: half / 2, lasts: 0.42, loud },
        pitch: getChord(bar).root + (half % 2) * 12,
    }));

/** The notes of the chord up and down again, so many to a beat. */
function playArpeggio(instrument: 'keys' | 'bell', bar: number, perBeat: number, loud: number) {
    const { notes } = getChord(bar);
    const way = [0, 1, 2, 3, 2, 1];
    return Array.from({ length: 4 * perBeat }, (_, index): Note => {
        const pitch = (notes[way[index % way.length] ?? 0] ?? 60) + 12;
        return { instrument, beat: index / perBeat, lasts: 1 / perBeat, pitch, loud };
    });
}

const playMelody = (bar: number, higher: number, loud: number): Note[] =>
    (MELODY[bar % MELODY.length] ?? []).map(([beat, lasts, pitch]) => ({
        ...{ instrument: 'lead', beat, lasts, loud },
        pitch: pitch + higher,
    }));

const beatDrum = (instrument: 'kick' | 'hat' | 'clap', beats: readonly number[], loud: number) =>
    beats.map((beat): Note => ({ instrument, beat, lasts: 0.25, loud }));

const EVERY_BEAT = [0, 1, 2, 3];
const BETWEEN = [0.5, 1.5, 2.5, 3.5];

type Part = (bar: number, isHeard: (voice: string) => boolean) => readonly Note[];

const PARTS: Readonly<Record<string, Part>> = {
    /** One more instrument in every bar, as the lights come on. */
    overture: (bar) => [
        ...playPad(bar, 0.5),
        ...(bar > 0 ? playArpeggio('keys', bar, 2, 0.35) : []),
        ...(bar > 1 ? playBass(bar, 0.5) : []),
        ...(bar > 2 ? beatDrum('hat', BETWEEN, 0.4) : []),
    ],
    verse: (bar) => [
        ...playPad(bar, 0.5),
        ...playBass(bar, 0.65),
        ...playArpeggio('keys', bar, 2, 0.4),
        ...beatDrum('kick', [0, 2], 0.8),
        ...beatDrum('clap', [1, 3], 0.4),
        ...beatDrum('hat', BETWEEN, 0.35),
        // Where the water comes down.
        { instrument: 'bell', beat: 0, lasts: 2, pitch: getChord(bar).notes[3] + 12, loud: 0.5 },
    ],
    /** Each loudspeaker has an instrument of its own, which goes with it. */
    chorus: (bar, isHeard) => [
        ...playPad(bar, 0.45),
        ...beatDrum('kick', EVERY_BEAT, 0.65),
        ...(isHeard('left') ? playArpeggio('bell', bar, 4, 0.75) : []),
        ...(isHeard('middle') ? playMelody(bar, 0, 1) : []),
        ...(isHeard('right') ? [...playBass(bar, 0.6), ...beatDrum('clap', [1, 3], 0.6)] : []),
    ],
    /** The music stops for a bar while the lights go out. */
    encore: (bar) =>
        bar === 0
            ? []
            : [
                  ...playPad(bar, 0.35),
                  ...playBass(bar, 0.65),
                  ...playMelody(bar, 12, 0.75),
                  ...beatDrum('kick', EVERY_BEAT, 0.8),
                  ...beatDrum('clap', [1, 3], 0.6),
                  ...beatDrum('hat', BETWEEN, 0.5),
              ],
};

export const lastSale: Song = {
    compose: (part, bar, without) => PARTS[part]?.(bar, (voice) => !without.includes(voice)) ?? [],
    end: [
        ...[41, 53, 57, 60, 64, 67].map((pitch): Note => ({
            instrument: 'pad',
            beat: 0,
            lasts: 6,
            pitch,
            loud: 0.6,
        })),
        { instrument: 'bell', beat: 0, lasts: 4, pitch: 88, loud: 0.5 },
        // One pair of hands, somewhere up in the gallery, which doesn't keep to the beat.
        ...beatDrum('clap', [9, 10.1, 11.3, 12.3, 13.6, 15.2], 0.3),
    ],
};
