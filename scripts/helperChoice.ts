// Which of the user's computers does a job for `remoteRun.mjs`, and what is said between them. Pure functions, so that
// the script only connects, copies and writes. The other side is `remoteBox.sh`.
import { createHash } from 'node:crypto';
import { getMedian } from './checkHistory.ts';

/** What a computer says when it is asked. */
export type Helper = {
    /** As in the name of its file in ~/.ssh. */
    name: string;
    system: 'mac' | 'linux';
    /** Our folder there. */
    root: string;
    /** How many it lends, which may be fewer than it has. */
    cores: number;
    gameTestWorkers: number;
    hasGraphics: boolean;
    /** Whether it takes new jobs. */
    isOpen: boolean;
    /** Whether a big job is running there. */
    isTurnTaken: boolean;
    jobs: HelperJob[];
};

/** `caller` is a name, the caller, and a star if it has changes that aren't committed. */
export type HelperJob = { state: string; seconds: number; caller: string; title: string };

/** Big jobs use the whole computer, so each has one at a time. Small ones run beside it. */
export type JobSize = 'big' | 'small';

/** One job that a computer did, as one line of logs/remoteRuns.jsonl in the main checkout. */
export type RemoteRun = {
    at: string;
    helper: string;
    command: string;
    seconds: number;
    code: number;
};

/** Undefined for an answer that stops halfway, or isn't one. */
export function readAnswer(name: string, text: string): Helper | undefined {
    const lines = text.split('\n').map((line) => line.trimEnd());
    const find = (key: string) =>
        lines.find((line) => line.startsWith(`${key} `))?.slice(key.length + 1);
    const system = find('system');
    const root = find('root');
    const cores = Number(find('cores'));
    const gameTestWorkers = Number(find('gameTestWorkers'));
    const turn = find('turn');
    if ((system !== 'mac' && system !== 'linux') || !root?.startsWith('/')) return undefined;
    if (!(cores >= 1) || !(gameTestWorkers >= 1) || turn === undefined) return undefined;
    const jobs = lines.flatMap((line) => {
        const [, state, seconds, caller, title] =
            /^job (\w+) (\d+) ([^\t]*)\t(.*)$/.exec(line) ?? [];
        if (state === undefined || caller === undefined || title === undefined) return [];
        return [{ state, seconds: Number(seconds), caller, title }];
    });
    return {
        ...{ name, system, root, cores, gameTestWorkers, jobs },
        hasGraphics: find('graphics') === 'yes',
        isOpen: find('state') === 'open',
        isTurnTaken: turn === 'taken',
    };
}

const WHOLE_CHECKS = /(^|\s)(check|verify|test:game|perf)(\s|$)/;
/** What opens the game or draws pictures. */
const GRAPHICS =
    /(^|\s)(verify|test:game|perf|photograph|playtest|playwright test|(models|moves|bodies):\S+|icons)(\s|$)/;

/** Whether a command runs all the game tests, rather than those of a file or a name. */
function runsAllGameTests(command: string[]): boolean {
    const start = command.indexOf('playwright');
    if (start < 0 || command[start + 1] !== 'test') return false;
    const rest = command.slice(start + 2);
    if (rest.some((word) => /^(-g|--grep)(=|$)/.test(word))) return false;
    // A word after an option may be its value, such as in `--workers 6`.
    return !rest.some(
        (word, index) => !word.startsWith('-') && !/^-[^=]*$/.test(rest[index - 1] ?? ''),
    );
}

export const getJobSize = (command: string[]): JobSize =>
    WHOLE_CHECKS.test(command.join(' ')) || runsAllGameTests(command) ? 'big' : 'small';

export const needsGraphics = (command: string[]): boolean => GRAPHICS.test(command.join(' '));

/** Whether a computer has what a job needs: `mac`, `linux`, `graphics` or the name of one computer. */
export const hasAll = (helper: Helper, needs: string[]): boolean =>
    needs.every((need) =>
        need === 'graphics' ? helper.hasGraphics : need === helper.system || need === helper.name,
    );

/** Asks for no more workers than the computer lends, where a command says how many it wants. */
export function fitWorkers(command: string[], helper: Helper): string[] {
    const fit = (option: string, wanted: string): string => {
        const most = option === '--maxWorkers' ? helper.cores : helper.gameTestWorkers;
        const count = wanted.endsWith('%')
            ? Math.round((helper.cores * parseFloat(wanted)) / 100)
            : Number(wanted);
        return Number.isNaN(count) ? wanted : String(Math.max(1, Math.min(count, most)));
    };
    return command.map((word, index) => {
        const [, option, wanted] = /^(--workers|--maxWorkers|-j)=(.+)$/.exec(word) ?? [];
        if (option !== undefined && wanted !== undefined) return `${option}=${fit(option, wanted)}`;
        const before = command[index - 1] ?? '';
        return /^(--workers|--maxWorkers|-j)$/.test(before) ? fit(before, word) : word;
    });
}

/** How many of its latest runs of a command say how fast a computer is. */
const LATEST_RUNS = 5;

/**
 * The computers in the order to try them: those without a big job first, then the fastest. How fast they are
 * is known from the same command, or else from others that all of them have run, or else from their cores.
 */
export function orderHelpers(helpers: Helper[], runs: RemoteRun[], command: string): Helper[] {
    const getUsual = (name: string, which: string) =>
        getMedian(
            runs
                .filter((run) => run.helper === name && run.command === which && run.code === 0)
                .slice(-LATEST_RUNS)
                .map((run) => run.seconds),
        );
    const others = [...new Set(runs.map((run) => run.command))];
    const isShared = (which: string) =>
        helpers.every(({ name }) => getUsual(name, which) !== undefined);
    const shared = isShared(command) ? [command] : others.filter(isShared);
    /** How many times as long as the fastest it takes, on average. */
    const getSlowness = (name: string) =>
        shared.reduce((sum, which) => {
            const fastest = Math.min(...helpers.map((one) => getUsual(one.name, which)!));
            // A second more, as commands that take no time at all say nothing.
            return sum + (getUsual(name, which)! + 1) / (fastest + 1);
        }, 0) / Math.max(1, shared.length);
    return [...helpers].sort(
        (a, b) =>
            Number(a.isTurnTaken) - Number(b.isTurnTaken) ||
            getSlowness(a.name) - getSlowness(b.name) ||
            b.cores - a.cores,
    );
}

/** The runs in a history file. A line that is cut off is left out. */
export function readRuns(text: string): RemoteRun[] {
    return text.split('\n').flatMap((line) => {
        try {
            const run = JSON.parse(line) as Partial<RemoteRun>;
            return run.helper !== undefined &&
                run.command !== undefined &&
                run.seconds !== undefined
                ? [run as RemoteRun]
                : [];
        } catch {
            return [];
        }
    });
}

/**
 * Takes the lines that `remoteBox.sh` says to us out of what a job prints. Give it the output as it comes: it
 * returns what to show, and calls `hear` with each message.
 */
export function makeListener(id: string, hear: (message: string) => void) {
    const start = `\x1e${id} `;
    let held = '';
    return (chunk: string): string => {
        let shown = '';
        held += chunk;
        while (held !== '') {
            const at = held.indexOf('\x1e');
            if (at < 0) {
                shown += held;
                held = '';
                break;
            }
            shown += held.slice(0, at);
            held = held.slice(at);
            // Not enough of it yet to know.
            if (start.startsWith(held)) break;
            if (!held.startsWith(start)) {
                shown += held[0];
                held = held.slice(1);
                continue;
            }
            const end = held.indexOf('\n');
            if (end < 0) break;
            hear(held.slice(start.length, end).trimEnd());
            held = held.slice(end + 1);
        }
        return shown;
    };
}

const formatTime = (seconds: number) =>
    seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;

/** What a computer is doing, in a line or more, for `npm run remote -- --status`. */
export function describeHelper(name: string, helper: Helper | undefined): string[] {
    if (!helper) return [`${name}: not there`];
    const { jobs, system, cores, hasGraphics, isOpen, isTurnTaken } = helper;
    const what = [
        isOpen ? 'open' : 'wrapping up, takes no new jobs',
        `${system}, ${cores} cores`,
        ...(hasGraphics ? [] : ['no graphics card']),
        ...(jobs.length === 0 && !isTurnTaken ? ['nothing running'] : []),
    ];
    // Checkouts with the script from before write nothing down.
    const isUnknown = isTurnTaken && !jobs.some((job) => job.state !== 'waiting');
    return [
        `${name}: ${what.join(', ')}`,
        ...(isUnknown ? ['  running  a check that says no more about itself'] : []),
        ...jobs.map(
            ({ state, seconds, caller, title }) =>
                `  ${state}  ${caller}  ${title}  (${formatTime(seconds)})`,
        ),
    ];
}

/** Who runs a job, for the dashboard of the computer that does it. Not everybody has a name. */
export function describeCaller(name: string, branch: string, hasChanges: boolean): string {
    const plain = name
        .split('\n')[0]!
        .replaceAll(/[^\p{L}\p{N} ._-]/gu, '')
        .trim();
    return `${plain ? `${plain.slice(0, 16)}  ` : ''}${branch || '-'}${hasChanges ? '*' : ''}`;
}

/** The same short code of a public key that `lendComputer.sh` shows, for comparing them by eye. */
export const getKeyCode = (key: string): string =>
    createHash('sha256')
        .update(key.split(' ')[1] ?? '')
        .digest('hex')
        .replace(/^(.{4})(.{4})(.{4}).*/, '$1 $2 $3');

/** How to reach a computer that asks for a key, from the path that `lendComputer.sh` asks for. */
export function readOffer(path: string): { address: string; port: number } | undefined {
    const [, address, digits] = /^\/([a-z\d-]+\.local)\/(\d{4,5})$/i.exec(path) ?? [];
    const port = Number(digits);
    return address !== undefined && port >= 1024 && port <= 65535 ? { address, port } : undefined;
}
