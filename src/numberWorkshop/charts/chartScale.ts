export type ScaleKind = 'linear' | 'log';

export interface Scale {
    /** Where a value is, from 0 to 1. */
    place: (value: number) => number;
    ticks: readonly number[];
}

const STEPS = [1, 2, 5];

/** The least round number of 1, 2, 5, 10, 20 and so on that is at least this much. */
function roundUp(value: number): number {
    const power = 10 ** Math.floor(Math.log10(value));
    return ([...STEPS, 10].find((step) => step * power >= value * (1 - 1e-9)) ?? 10) * power;
}

/** A scale from 0 with a handful of ticks at round numbers, that has room for the largest value. */
function createLinearScale(values: readonly number[]): Scale {
    const most = Math.max(...values, 1e-9);
    const step = roundUp(most / 5);
    const count = Math.ceil(most / step - 1e-9);
    const end = step * count;
    return {
        place: (value) => value / end,
        ticks: Array.from({ length: count + 1 }, (_, index) => index * step),
    };
}

/** A scale on which twice as much is always the same distance. Ticks are at 1, 2 and 5 times powers of ten. */
function createLogScale(values: readonly number[]): Scale {
    const above = values.filter((value) => value > 0);
    const least = Math.min(...above) / 1.1;
    const most = Math.max(...above) * 1.1;
    const [from, to] = [Math.log(least), Math.log(most)];
    const ticks: number[] = [];
    for (let power = Math.floor(Math.log10(least)); power <= Math.log10(most); power++)
        for (const step of STEPS) {
            const tick = Number((step * 10 ** power).toPrecision(1));
            if (tick >= least && tick <= most) ticks.push(tick);
        }
    return { place: (value) => (Math.log(Math.max(value, least)) - from) / (to - from), ticks };
}

export const createScale = (kind: ScaleKind, values: readonly number[]): Scale =>
    kind === 'log' ? createLogScale(values) : createLinearScale(values);
