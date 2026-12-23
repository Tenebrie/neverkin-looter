/**
 * Whose turn it is to be drawn, so that every part is drawn `rate` times a second, however many frames
 * the screen shows. On a fast screen they are spread over the frames, rather than all in one that is
 * then late.
 */
export function createTurns(parts: number, rate: number) {
    let next = 0;
    // All of them at first.
    let owed = parts;
    return {
        /** The parts to draw now, those that have waited longest first. */
        take(seconds: number): number[] {
            // A little is forgiven, or a frame that is a hair early would leave one out.
            owed = Math.min(parts, owed + parts * rate * seconds);
            const count = Math.floor(owed + 0.2);
            owed -= count;
            const taken = Array.from({ length: count }, (_, i) => (next + i) % parts);
            next = (next + count) % parts;
            return taken;
        },
        /** Everything is to be drawn again, such as in another size. */
        restart(): void {
            owed = parts;
        },
    };
}
