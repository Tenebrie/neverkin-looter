// Whether the unit tests notice when the code is wrong: breaks it in one small place after another, such as
// a plus that becomes a minus, runs the tests that reach that place, and lists the changes that none noticed.
//   npm run test:mutants -- src/sim/ailments.ts
//   npm run remote -- npm run test:mutants -- src/sim/stats.ts src/sim/buffs.ts
// Takes about a minute to begin, and one more for 50 changes, so give it only the files in question and let
// long runs go to the other computer. Not every change listed is a gap: some make no difference to the game.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { countCores } from './lentCores.ts';

const FOLDER = 'logs/mutants';
const files = process.argv.slice(2);
if (files.length === 0) {
    console.error('Say which files to break: npm run test:mutants -- src/sim/ailments.ts');
    process.exit(2);
}

mkdirSync(FOLDER, { recursive: true });
const report = `${FOLDER}/report.json`;
const config = {
    mutate: files,
    testRunner: 'vitest',
    plugins: ['@stryker-mutator/vitest-runner'],
    coverageAnalysis: 'perTest',
    // Those that only run as a file loads would need all of its tests again.
    ignoreStatic: true,
    concurrency: Math.max(1, Math.floor(countCores() / 2)),
    timeoutMS: 10_000,
    dryRunTimeoutMinutes: 6,
    tempDirName: `${FOLDER}/sandboxes`,
    // It copies the rest for each run. The board has a link to a folder, which it can't copy.
    ignorePatterns: ['backlog', 'docs', 'logs', 'dist', 'sounds', 'saves', 'models'].map(
        (folder) => `/${folder}`,
    ),
    reporters: ['json', 'html'],
    jsonReporter: { fileName: report },
    htmlReporter: { fileName: `${FOLDER}/index.html` },
};
writeFileSync(`${FOLDER}/config.json`, JSON.stringify(config));
const { status } = spawnSync('npx', ['stryker', 'run', `${FOLDER}/config.json`], {
    stdio: 'inherit',
});
if (status !== 0) process.exit(status ?? 1);

const MISSED = new Set(['Survived', 'NoCoverage']);
const CAUGHT = new Set(['Killed', 'Timeout']);
const shorten = (text) => text.replaceAll(/\s+/g, ' ').slice(0, 90);
for (const [file, { source, mutants: all }] of Object.entries(
    JSON.parse(readFileSync(report, 'utf8')).files,
)) {
    const lines = source.split('\n');
    // What runs as the file loads is over before it can be broken, so nothing could notice.
    const mutants = all.filter((one) => !one.static);
    const caught = mutants.filter((one) => CAUGHT.has(one.status)).length;
    const missed = mutants.filter((one) => MISSED.has(one.status));
    const share = Math.round((100 * caught) / Math.max(1, caught + missed.length));
    console.log(`\n${file}: ${share}% of ${caught + missed.length} changes noticed. Not these:`);
    for (const { location, replacement = '', status: how } of missed) {
        const { start, end } = location;
        const inLine = end.line === start.line ? end.column - 1 : undefined;
        const before = lines[start.line - 1].slice(start.column - 1, inLine);
        const untested = how === 'NoCoverage' ? ' (no test gets here)' : '';
        console.log(`  ${start.line}: ${shorten(before)}  =>  ${shorten(replacement)}${untested}`);
    }
}
console.log(`\nIn the code: ${process.cwd()}/${FOLDER}/index.html`);
