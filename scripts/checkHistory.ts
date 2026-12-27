// How long checks take, run after run: the history that `npm run check` and `npm run verify` keep in
// logs/checks.jsonl, and what it says. Pure functions, so that the scripts only read and write.
import { basename, join, relative } from 'node:path';

/**
 * Which command ran: `check` has the fast steps, `verify` the game tests as well. The game tests
 * load the machine, so each kind is compared only with runs of its own.
 */
export type CheckKind = 'check' | 'verify';

/** One run, as one line of the history. Times are in seconds, files relative to the repo. */
export type CheckRun = {
    kind: CheckKind;
    at: string;
    /** Both are null when git couldn't tell. */
    commit: string | null;
    dirty: boolean | null;
    /** What git calls everything that was checked, changes that aren't committed included. Older runs have none. */
    tree?: string | null;
    ok: boolean;
    seconds: number;
    steps: Record<string, number>;
    tests: Record<string, number>;
    game: Record<string, number>;
    /** The steps and tests that failed. Runs from before this was kept have none. */
    failed?: string[];
};

type Times = Record<string, number>;
type TimesOf = (run: CheckRun) => Times;

/** How many passing runs make up what is usual. */
export const USUAL_RUNS = 10;
/** A time warns when it is more than this many times its usual... */
export const SLOWER_FACTOR = 1.5;
/** ...and at least this many seconds longer, so that tiny times don't warn over noise. */
export const SLOWER_SECONDS = 1;

const GROUPS: { name: string; plural: string; timesOf: TimesOf }[] = [
    { name: 'step', plural: 'steps', timesOf: (run) => run.steps },
    { name: 'test', plural: 'tests', timesOf: (run) => run.tests },
    { name: 'game', plural: 'game tests', timesOf: (run) => run.game },
];

/** The runs in a history file. Lines that aren't a run, such as half a line, are left out. */
export function readHistory(text: string): CheckRun[] {
    return text.split('\n').flatMap((line) => {
        if (!line.trim()) return [];
        try {
            const run = JSON.parse(line) as Partial<CheckRun>;
            return run.kind && run.steps && run.tests && run.game ? [run as CheckRun] : [];
        } catch {
            return [];
        }
    });
}

export function getMedian(values: number[]): number | undefined {
    if (values.length === 0) return undefined;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/**
 * The median of each name over the latest passing runs of a kind, leaving out the `skip` latest.
 * Each name counts only the runs that have it, so a new test file soon has a usual time of its own.
 */
export function getUsualTimes(
    history: CheckRun[],
    kind: CheckKind,
    timesOf: TimesOf,
    skip = 0,
    count = USUAL_RUNS,
): Times {
    const values = new Map<string, number[]>();
    for (const run of history.filter((run) => run.ok && run.kind === kind).reverse()) {
        for (const [name, seconds] of Object.entries(timesOf(run))) {
            const list = values.get(name) ?? [];
            list.push(seconds);
            values.set(name, list);
        }
    }
    const usual: Times = {};
    for (const [name, list] of values) {
        const median = getMedian(list.slice(skip, skip + count));
        if (median !== undefined) usual[name] = median;
    }
    return usual;
}

export const formatSeconds = (seconds: number) => `${seconds.toFixed(seconds < 1 ? 2 : 1)}s`;

/** Steps keep their names; files are shown by name alone, which is unique in this repo. */
const nameOf = (group: string, name: string) => (group === 'step' ? name : basename(name));

/** A line for each step and file of `run` that was much slower than usual in `history`. */
export function findSlowdowns(history: CheckRun[], run: CheckRun): string[] {
    return GROUPS.flatMap(({ name: group, timesOf }) => {
        const usual = getUsualTimes(history, run.kind, timesOf);
        return Object.entries(timesOf(run)).flatMap(([name, seconds]) => {
            const median = usual[name];
            if (median === undefined) return [];
            if (seconds <= median * SLOWER_FACTOR || seconds - median < SLOWER_SECONDS) return [];
            const shown = nameOf(group, name);
            return [
                `slower: ${shown} ${formatSeconds(seconds)} (usually ${formatSeconds(median)})`,
            ];
        });
    });
}

/** The slowest unit test files and game test files of a run, a line for each kind. */
export function listSlowest(run: CheckRun, count = 3): string[] {
    return GROUPS.filter(({ name }) => name !== 'step').flatMap(({ name, plural, timesOf }) => {
        const slowest = Object.entries(timesOf(run))
            .sort(([, a], [, b]) => b - a)
            .slice(0, count)
            .map(([file, seconds]) => `${nameOf(name, file)} ${formatSeconds(seconds)}`);
        return slowest.length > 0 ? [`slowest ${plural}: ${slowest.join(', ')}`] : [];
    });
}

/**
 * For each kind of run, each step's median over the latest passing runs and over as many before
 * those, so that a slow creep shows even when no single run warns.
 */
export function summarizeTrend(history: CheckRun[], count = USUAL_RUNS): string[] {
    const kinds: CheckKind[] = ['check', 'verify'];
    const lines = kinds.flatMap((kind) => {
        const passing = history.filter((run) => run.ok && run.kind === kind).length;
        if (passing === 0) return [];
        const withTotal = (run: CheckRun) => ({ ...run.steps, total: run.seconds });
        const latest = getUsualTimes(history, kind, withTotal, 0, count);
        const before = getUsualTimes(history, kind, withTotal, count, count);
        const cell = (seconds: number | undefined) =>
            (seconds === undefined ? '-' : seconds.toFixed(1)).padStart(9);
        const change = (now: number | undefined, then: number | undefined) =>
            now === undefined || then === undefined || then === 0
                ? ''
                : `${now >= then ? '+' : ''}${Math.round((now / then - 1) * 100)}%`.padStart(7);
        const width = Math.max(...Object.keys(latest).map((name) => name.length));
        return [
            `npm run ${kind}: median seconds of the latest ${count} passing runs and the ${count} before (${passing} in all)`,
            `${''.padEnd(width + 2)}${'latest'.padStart(9)}${'before'.padStart(9)}`,
            ...Object.keys(latest).map(
                (name) =>
                    `  ${name.padEnd(width)}${cell(latest[name])}${cell(before[name])}` +
                    change(latest[name], before[name]),
            ),
        ];
    });
    return lines.length > 0 ? lines : ['no passing runs yet'];
}

/**
 * Tests that failed in a run and passed in another of exactly the same files, so by chance, the most
 * frequent first.
 */
export function listFlaky(history: CheckRun[]): string[] {
    /** The same for two runs only if they checked the same. */
    const nameOf = ({ tree, commit, dirty }: CheckRun) =>
        tree ?? (dirty === false ? commit : null) ?? undefined;
    const known = history.filter((run) => nameOf(run) !== undefined);
    const counts = new Map<string, number>();
    for (const run of known) {
        const hasPassed = known.some(
            (other) => other.ok && nameOf(other) === nameOf(run) && other.kind === run.kind,
        );
        if (!hasPassed) continue;
        for (const name of run.failed ?? []) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts]
        .sort(([, a], [, b]) => b - a)
        .map(([name, count]) => `failed by chance ${count}x: ${name}`);
}

/** What Vitest's JSON reporter writes, as far as it is read here. */
export type VitestReport = {
    testResults: {
        name: string;
        startTime: number;
        endTime: number;
        assertionResults?: { fullName: string; status: string }[];
    }[];
};

/** The unit tests that failed, by file and name. */
export const getVitestFailures = (report: VitestReport, root: string): string[] =>
    report.testResults.flatMap(({ name, assertionResults = [] }) =>
        assertionResults
            .filter(({ status }) => status === 'failed')
            .map(({ fullName }) => `${relative(root, name)}: ${fullName}`),
    );

/** Seconds of each unit test file, from Vitest's JSON report. */
export function getVitestTimes(report: VitestReport, root: string): Times {
    return Object.fromEntries(
        report.testResults.map((file) => [
            relative(root, file.name),
            (file.endTime - file.startTime) / 1000,
        ]),
    );
}

type PlaywrightSuite = {
    file: string;
    suites?: PlaywrightSuite[];
    specs: { title?: string; ok?: boolean; tests: { results: { duration: number }[] }[] }[];
};

/** What Playwright's JSON reporter writes, as far as it is read here. */
export type PlaywrightReport = { config: { rootDir: string }; suites: PlaywrightSuite[] };

/**
 * Seconds of each game test file, from Playwright's JSON report: every test in it, retries
 * included, added up. Tests run side by side, so this is the work a file costs, not wall time.
 */
export function getPlaywrightTimes(report: PlaywrightReport, root: string): Times {
    const sumOf = (suite: PlaywrightSuite): number =>
        suite.specs
            .flatMap((spec) => spec.tests.flatMap((test) => test.results))
            .reduce((sum, result) => sum + result.duration, 0) +
        (suite.suites ?? []).reduce((sum, inner) => sum + sumOf(inner), 0);
    const times: Times = {};
    for (const suite of report.suites) {
        const file = relative(root, join(report.config.rootDir, suite.file));
        times[file] = (times[file] ?? 0) + sumOf(suite) / 1000;
    }
    return times;
}

/** The game tests that failed, by file and name. */
export function getPlaywrightFailures(report: PlaywrightReport, root: string): string[] {
    const listIn = (suite: PlaywrightSuite): string[] => [
        ...suite.specs
            .filter(({ ok }) => ok === false)
            .map(
                ({ title }) =>
                    `${relative(root, join(report.config.rootDir, suite.file))}: ${title}`,
            ),
        ...(suite.suites ?? []).flatMap(listIn),
    ];
    return report.suites.flatMap(listIn);
}
