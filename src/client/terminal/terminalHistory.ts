const STORED_AS = 'entailorment-terminal-history';
const MOST_LINES = 200;

/** The lines that were run, the latest last. Kept for all of the browser, as a shell does. */
export interface TerminalHistory {
    readonly lines: readonly string[];
    add(line: string): void;
}

export function createTerminalHistory(
    storage: Pick<Storage, 'getItem' | 'setItem'>,
): TerminalHistory {
    const load = (): string[] => {
        try {
            const stored: unknown = JSON.parse(storage.getItem(STORED_AS) ?? '[]');
            return Array.isArray(stored)
                ? stored.filter((line): line is string => typeof line === 'string')
                : [];
        } catch {
            return [];
        }
    };
    let lines = load();
    return {
        get lines() {
            return lines;
        },
        add(line) {
            if (line.trim() === '' || lines.at(-1) === line) return;
            lines = [...lines, line].slice(-MOST_LINES);
            storage.setItem(STORED_AS, JSON.stringify(lines));
        },
    };
}
