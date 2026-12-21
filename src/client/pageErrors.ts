/** Kept for reports. */
export interface PageError {
    /** ISO time. */
    at: string;
    message: string;
    stack?: string;
}

/** Starts listening for errors at once. Returns a way to get the latest, oldest first. */
export function collectPageErrors(limit = 20): () => PageError[] {
    const errors: PageError[] = [];
    const add = (message: string, cause: unknown) => {
        const stack = cause instanceof Error ? cause.stack : undefined;
        errors.push({ at: new Date().toISOString(), message, ...(stack && { stack }) });
        if (errors.length > limit) errors.shift();
    };
    window.addEventListener('error', ({ message, filename, lineno, colno, error }) =>
        add(`${message} (${filename}:${lineno}:${colno})`, error),
    );
    window.addEventListener('unhandledrejection', ({ reason }) =>
        add(
            `Unhandled rejection: ${reason instanceof Error ? reason.message : String(reason)}`,
            reason,
        ),
    );
    return () => [...errors];
}
