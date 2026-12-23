/** How long the same error is only counted after it was printed. */
const QUIET_MS = 10_000;

/**
 * What tells errors apart: the message, whatever numbers are in it, such as ids or positions, and the
 * place in the code.
 */
function identify(what: string, error: unknown): string {
    if (!(error instanceof Error)) return `${what} ${String(error)}`;
    const { name, message, stack = '' } = error;
    const places = stack.split('\n').filter((line) => line.startsWith('    at '));
    const words = message.replace(/-?\d+(\.\d+)?/g, '#');
    return [what, name, words, ...places].join('\n');
}

/**
 * Prints errors for whoever runs the server. One that comes again, perhaps in every tick, is printed
 * once and then counted, and how often it came follows every `quietMs`, until it stops.
 */
export function createErrorLog(
    print: (...parts: unknown[]) => void = (...parts) => console.error(...parts),
    quietMs = QUIET_MS,
): (what: string, error: unknown) => void {
    /** How often each came since it was last printed. */
    const repeats = new Map<string, number>();
    return (what, error) => {
        const key = identify(what, error);
        const count = repeats.get(key);
        if (count !== undefined) {
            repeats.set(key, count + 1);
            return;
        }
        print(what, error);
        const wait = () => {
            repeats.set(key, 0);
            // Doesn't keep a server running that is done.
            setTimeout(() => {
                const again = repeats.get(key) ?? 0;
                repeats.delete(key);
                if (again === 0) return;
                const times = again === 1 ? 'once more' : `${again} more times`;
                print(`${what} ${times} in ${quietMs / 1000} s:`, String(error));
                wait();
            }, quietMs).unref();
        };
        wait();
    };
}
