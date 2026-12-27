/** What someone sings, for clients to play along with the world's beat, see `beat.ts`. */
export interface Singing {
    /** Which song. */
    song: string;
    /** The part of it that they are in. It changes at the start of a bar. */
    part: string;
    /** The instruments that are silent now. */
    without?: readonly string[];
}
