/** How often the number changes, in milliseconds. Every frame would be too restless to read. */
const UPDATE_MS = 500;

/** Counts the frames of the last half second. Returns their rate when it is time for a new number. */
export function createFrameCount(): (time: number) => number | undefined {
    let since: number | undefined;
    let frames = 0;
    return (time) => {
        if (since === undefined) {
            since = time;
            return undefined;
        }
        frames++;
        if (time - since < UPDATE_MS) return undefined;
        const rate = Math.round((frames * 1000) / (time - since));
        since = time;
        frames = 0;
        return rate;
    };
}

/** Frames per second, small and grey in the corner. Call the result once a frame. */
export function createFpsCounter(host: HTMLElement): (time: number) => void {
    const element = document.createElement('div');
    element.id = 'fps';
    host.append(element);
    const count = createFrameCount();
    return (time) => {
        const rate = count(time);
        if (rate !== undefined) element.textContent = String(rate);
    };
}
