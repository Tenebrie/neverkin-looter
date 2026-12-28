/** How long work may hold up the page at once, in milliseconds. */
const SLICE_MS = 3;

/** Lets the browser draw and handle input first. Timers would do too, but Chrome holds them back after a key press. */
const letOthersGo = (): Promise<void> =>
    new Promise((resolve) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => {
            port1.close();
            resolve();
        };
        port2.postMessage(undefined);
    });

/**
 * Spreads long work over time, so that frames are drawn in between. Await `rest` often: it only waits once
 * the work has gone on for long enough.
 */
export function createTimeSlices(
    now: () => number = () => performance.now(),
    pause: () => Promise<void> = letOthersGo,
) {
    let startedAt = now();
    return {
        async rest(): Promise<void> {
            if (now() - startedAt < SLICE_MS) return;
            await pause();
            startedAt = now();
        },
    };
}
