import { BEAT, BEATS_IN_BAR } from '../../sim/beat.ts';
import type { Singing } from '../../sim/song.ts';
import type { Note, Song } from './songs/song.ts';

/** Notes are handed over this many beats before they are heard, so that a slow frame never makes one late. */
const AHEAD = 0.5;

/**
 * Follows what is sung, on the beat of the world. `play` gets each note once, with when it begins and for how long it is held,
 * both in seconds and by the time that `update` gets.
 */
export function createSongPlayer(
    songs: Readonly<Record<string, Song>>,
    play: (note: Note, at: number, seconds: number) => void,
) {
    let current: { song: string; part: string; since: number } | undefined;
    /** The next beat to hand over, counted from the start of the world. */
    let next: number | undefined;

    const playAll = (notes: readonly Note[], from: number) => {
        for (const note of notes) play(note, (from + note.beat) * BEAT, note.lasts * BEAT);
    };

    return {
        /** Call once per frame. `time` is that of the world, in seconds. */
        update(singing: Singing | undefined, time: number): void {
            if (!singing) {
                current = undefined;
                next = undefined;
                return;
            }
            const now = time / BEAT;
            // At first, and after a pause or in another world.
            if (next === undefined || next < now - AHEAD || next > now + AHEAD + 1)
                next = Math.ceil(now);
            for (; next <= now + AHEAD; next++) {
                const bar = Math.floor(next / BEATS_IN_BAR);
                const beat = next % BEATS_IN_BAR;
                const isOther = current?.song !== singing.song || current.part !== singing.part;
                if (beat === 0 && isOther)
                    current = { song: singing.song, part: singing.part, since: bar };
                if (!current) continue;
                const notes =
                    songs[current.song]?.compose(
                        current.part,
                        bar - current.since,
                        singing.without ?? [],
                    ) ?? [];
                playAll(
                    notes.filter((note) => Math.floor(note.beat) === beat),
                    bar * BEATS_IN_BAR,
                );
            }
        },
        /** Whoever sang is dead, so the song ends on the next beat that isn't handed over yet. */
        finish(song: string, time: number): void {
            if (current?.song !== song) return;
            playAll(songs[song]?.end ?? [], next ?? Math.ceil(time / BEAT));
            current = undefined;
            next = undefined;
        },
    };
}
