export type Instrument = 'pad' | 'bass' | 'keys' | 'bell' | 'lead' | 'kick' | 'hat' | 'clap';

export interface Note {
    instrument: Instrument;
    /** When it begins, in beats from the start of the bar. */
    beat: number;
    /** For how many beats it is held. */
    lasts: number;
    /** As a MIDI number, where 69 is the A at 440 Hz. Drums have none. */
    pitch?: number;
    /** From 0 to 1. */
    loud: number;
}

/** A song that is written down rather than recorded, so that it can follow a fight from bar to bar. */
export interface Song {
    /** The notes of a bar, which is counted from the start of the part. */
    compose(part: string, bar: number, without: readonly string[]): readonly Note[];
    /** What is heard from the next beat on once whoever sang it is dead. */
    end: readonly Note[];
}
