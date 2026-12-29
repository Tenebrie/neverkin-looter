// Runs every check, even if one fails, and prints output only for failures.
//   npm run verify    every check, the game tests too
//   npm run check     the fast ones: everything but the game tests (--fast)
// These run in parallel, so a performance budget must run on its own afterwards.
// Each run adds a line to logs/checks.jsonl: how long each step, unit test file and game test file
// took. A time much slower than usual gets a warning, which never fails the run.
// `npm run check:times` sums the history up.
import { execFileSync, execSync, spawn } from 'node:child_process';
import {
    appendFileSync,
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
    findSlowdowns,
    getPlaywrightFailures,
    getPlaywrightTimes,
    getVitestFailures,
    getVitestTimes,
    listSlowest,
    readHistory,
} from './checkHistory.ts';
import { countCores } from './lentCores.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HISTORY = join(root, 'logs/checks.jsonl');
const { values } = parseArgs({ options: { fast: { type: 'boolean', default: false } } });
const kind = values.fast ? 'check' : 'verify';
const fastChecks = ['typecheck', 'typecheck:sim', 'lint', 'format:check', 'test', 'build'];
const checks = values.fast ? fastChecks : [...fastChecks, 'test:game'];

// The JSON reports go to a folder of this run's own, as other agents may be verifying at once.
const reports = mkdtempSync(join(tmpdir(), 'verify-'));
const vitestReport = join(reports, 'vitest.json');
const playwrightReport = join(reports, 'playwright.json');
// The usual reporters stay, so that failures read as they do from `npm test` and `npm run test:game`.
const extraArgs = {
    // Fewer workers than by default, which would take every core and leave the linter waiting.
    test: [
        `--maxWorkers=${Math.max(1, Math.round(countCores() * 0.65))}`,
        '--reporter=default',
        '--reporter=json',
        `--outputFile.json=${vitestReport}`,
    ],
    'test:game': ['--reporter=list,json'],
};
const env = { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: playwrightReport };

/** Keeping the history never stops the checks, so a broken git only leaves the commit unknown. */
const git = (command) => {
    try {
        return execSync(`git ${command}`, { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trim();
    } catch {
        return null;
    }
};
const commit = git('rev-parse --short HEAD');
const status = git('status --porcelain');
const dirty = status === null ? null : status !== '';
/** What git would call all files as they are now, worked out beside its own index. */
const readTree = () => {
    const index = join(reports, 'index');
    try {
        copyFileSync(git('rev-parse --path-format=absolute --git-path index'), index);
        const options = { cwd: root, env: { ...process.env, GIT_INDEX_FILE: index } };
        execFileSync('git', ['add', '--all'], { ...options, stdio: 'ignore' });
        return execFileSync('git', ['write-tree'], { ...options, encoding: 'utf8' }).trim();
    } catch {
        return null;
    }
};
const tree = readTree();
const startedAt = new Date();

const run = (name) =>
    new Promise((resolve) => {
        const start = Date.now();
        let output = '';
        const extra = extraArgs[name] ? ['--', ...extraArgs[name]] : [];
        const child = spawn('npm', ['run', '--silent', name, ...extra], { env });
        child.stdout.on('data', (chunk) => (output += chunk));
        child.stderr.on('data', (chunk) => (output += chunk));
        child.on('error', (error) => (output += error.message));
        child.on('close', (code) => {
            const seconds = (Date.now() - start) / 1000;
            console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name} (${seconds.toFixed(1)}s)`);
            resolve({ name, ok: code === 0, output, seconds });
        });
    });

const results = await Promise.all(checks.map(run));
const failures = results.filter((result) => !result.ok);

/** A report is missing when its step broke before writing it; its files then go unrecorded. */
const readReport = (file) => {
    try {
        return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
        return null;
    }
};
const vitest = readReport(vitestReport);
const playwright = readReport(playwrightReport);
rmSync(reports, { recursive: true, force: true });

const round = (seconds) => Math.round(seconds * 1000) / 1000;
const rounded = (times) =>
    Object.fromEntries(Object.entries(times).map(([name, seconds]) => [name, round(seconds)]));
const thisRun = {
    kind,
    at: startedAt.toISOString(),
    commit,
    dirty,
    tree,
    ok: failures.length === 0,
    seconds: round((Date.now() - startedAt.getTime()) / 1000),
    steps: rounded(Object.fromEntries(results.map(({ name, seconds }) => [name, seconds]))),
    tests: rounded(vitest ? getVitestTimes(vitest, root) : {}),
    game: rounded(playwright ? getPlaywrightTimes(playwright, root) : {}),
    failed: [
        ...failures.map(({ name }) => name),
        ...(vitest ? getVitestFailures(vitest, root) : []),
        ...(playwright ? getPlaywrightFailures(playwright, root) : []),
    ],
};
const history = existsSync(HISTORY) ? readHistory(readFileSync(HISTORY, 'utf8')) : [];
mkdirSync(dirname(HISTORY), { recursive: true });
appendFileSync(HISTORY, JSON.stringify(thisRun) + '\n');

for (const line of [...listSlowest(thisRun), ...findSlowdowns(history, thisRun)]) console.log(line);
for (const { name, output } of failures) console.error(`\n--- ${name} ---\n${output}`);
process.exitCode = failures.length > 0 ? 1 : 0;
