// How much of the code the unit tests run, by folder, and the largest files that they never touch:
//   npm run test:coverage
// The page in logs/coverage/index.html shows it line by line. Game tests aren't counted, though they
// run most of the client.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';

const FOLDER = 'logs/coverage';
/** Folders of `src/client` have a line of their own, as drawing and logic differ. */
const getFolder = (file) => {
    const parts = file.split('/').slice(0, -1);
    return parts.slice(0, parts[1] === 'client' ? 3 : 2).join('/');
};

const { status } = spawnSync(
    'npx',
    [
        ...['vitest', 'run', '--reporter=dot', '--coverage.enabled', '--coverage.provider=v8'],
        // Counting makes slow tests slower.
        '--testTimeout=30000',
        ...['--coverage.include=src/**/*.ts', '--coverage.exclude=**/*.test.ts'],
        ...['--coverage.reporter=json-summary', '--coverage.reporter=html'],
        ...[`--coverage.reportsDirectory=${FOLDER}`, '--coverage.reportOnFailure'],
    ],
    { stdio: 'inherit' },
);

const { total, ...files } = JSON.parse(readFileSync(`${FOLDER}/coverage-summary.json`, 'utf8'));
const folders = new Map();
const untouched = [];
for (const [path, { lines, branches }] of Object.entries(files)) {
    const file = relative(process.cwd(), path);
    const folder = getFolder(file);
    const sum = folders.get(folder) ?? { lines: [0, 0], branches: [0, 0] };
    for (const [kind, { covered, total: all }] of Object.entries({ lines, branches })) {
        sum[kind][0] += covered;
        sum[kind][1] += all;
    }
    folders.set(folder, sum);
    if (lines.covered === 0 && lines.total > 0) untouched.push({ file, lines: lines.total });
}
const show = ([covered, all]) => `${all ? Math.round((100 * covered) / all) : 100}%`.padStart(5);
const line = (name, lines, branches) =>
    console.log(
        `${name.padEnd(28)}${show(lines)}${show(branches).padStart(10)}${`${lines[1]}`.padStart(9)}`,
    );
console.log(`\n${'folder'.padEnd(28)}lines  branches  of lines`);
for (const [name, { lines, branches }] of [...folders].sort(([a], [b]) => a.localeCompare(b)))
    line(name, lines, branches);
line('all', ...['lines', 'branches'].map((kind) => [total[kind].covered, total[kind].total]));
console.log('\nLargest files without any:');
for (const { file, lines } of untouched.sort((a, b) => b.lines - a.lines).slice(0, 10))
    console.log(`${`${lines}`.padStart(6)}  ${file}`);
console.log(`\nLine by line: ${process.cwd()}/${FOLDER}/index.html`);
process.exitCode = status ?? 1;
