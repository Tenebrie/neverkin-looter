export interface Summary {
    count: number;
    sum: number;
    median: number;
    p95: number;
    max: number;
}

/** Collects numbers by name, and sums them up on request. */
export interface Meter {
    record(name: string, value: number): void;
    /** Summarises everything since the last call. */
    take(): Record<string, Summary>;
}

export function createMeter(): Meter {
    let samples = new Map<string, number[]>();
    return {
        record(name, value) {
            const values = samples.get(name);
            if (values) values.push(value);
            else samples.set(name, [value]);
        },
        take() {
            const taken = samples;
            samples = new Map();
            return Object.fromEntries(
                [...taken].map(([name, values]) => [name, summarise(values)]),
            );
        },
    };
}

function summarise(values: readonly number[]): Summary {
    const sorted = values.toSorted((a, b) => a - b);
    const at = (share: number) => round(sorted[Math.floor(share * (sorted.length - 1))] ?? 0);
    const sum = round(values.reduce((total, value) => total + value, 0));
    return { count: values.length, sum, median: at(0.5), p95: at(0.95), max: at(1) };
}

const round = (value: number) => Math.round(value * 1000) / 1000;
