/** Numbers from 0 to 1 that look random, but are the same every time for the same start, a whole number above 0. */
export function createRandom(start: number): () => number {
    let state = start;
    return () => {
        state = (state * 16807) % 2147483647;
        return state / 2147483647;
    };
}
