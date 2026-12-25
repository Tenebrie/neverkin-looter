const STORED_AS = 'entailorment-frame-rate';
/** Frames per second while another window has the focus. */
const IN_BACKGROUND = 30;
/** How much earlier than due a frame may come, in milliseconds, as screens aren't exact. */
const EARLY = 1;

/** The most frames per second that players can choose. At Infinity, the browser decides. */
export const FRAME_RATES = [30, 60, 90, 120, 144, 165, 240, Infinity] as const;

/** Says whether to draw at a time in milliseconds, so that there are at most so many frames per second. */
export function createFrameLimiter(): (time: number, rate: number) => boolean {
    let next = -Infinity;
    return (time, rate) => {
        if (time < next - EARLY) return false;
        const between = 1000 / rate;
        // On from when it was due, so that a screen whose rate isn't a multiple gets as many on average.
        next = next + between > time ? next + between : time + between;
        return true;
    };
}

/** How often the game draws, as chosen in this browser. */
export interface FrameRate {
    limit: number;
}

export function createFrameRate(): FrameRate & { isDue(time: number): boolean } {
    const stored = Number(localStorage.getItem(STORED_AS));
    let limit: number = FRAME_RATES.find((rate) => rate === stored) ?? Infinity;
    const limitFrames = createFrameLimiter();
    return {
        get limit() {
            return limit;
        },
        set limit(rate) {
            limit = rate;
            localStorage.setItem(STORED_AS, `${rate}`);
        },
        isDue: (time) =>
            limitFrames(time, document.hasFocus() ? limit : Math.min(limit, IN_BACKGROUND)),
    };
}
