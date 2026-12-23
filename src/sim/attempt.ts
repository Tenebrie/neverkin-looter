/**
 * Runs a piece of the simulation that may throw, such as code in content. If it does, that is reported
 * and only what was left of the piece is lost. Returns undefined then.
 */
export type Attempt = <Result>(run: () => Result) => Result | undefined;

/** A host that throws what it is told, as in tests, still ends whatever is running. */
export const createAttempt =
    (onError: (error: unknown) => void): Attempt =>
    (run) => {
        try {
            return run();
        } catch (error) {
            onError(error);
            return undefined;
        }
    };
