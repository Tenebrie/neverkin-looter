// What changed in the project's instruction files since the last housekeeping run.
//   npm run housekeep              list changed files (git, plus the memory folder, which is outside git)
//   npm run housekeep -- --diff    the same, with the diffs
//   npm run housekeep -- --all     list every file in scope, for a full sweep
//   npm run housekeep -- --mark    record the current state as housekept
// The mark lives in .claude/housekeeping.json: the commit, and a hash of each memory file.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Worktrees share the memories of the main checkout, whose git folder they use.
const gitDir = execSync('git rev-parse --path-format=absolute --git-common-dir', {
    cwd: root,
    encoding: 'utf8',
}).trim();
const mainCheckout = dirname(gitDir);
const memoryDir = join(homedir(), '.claude/projects', mainCheckout.replace(/[/.]/g, '-'), 'memory');
const markFile = join(root, '.claude/housekeeping.json');
// Everything that instructs an agent or me. Not the game, its design notes or its tests.
const SCOPE = [
    'CLAUDE.md',
    '.claude/agents',
    'docs/decisions.md',
    'docs/open-work.md',
    'docs/instructionPractices.md',
    'scripts',
    'package.json',
];

const run = (command) => execSync(command, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
const args = new Set(process.argv.slice(2));
const head = run('git rev-parse --short HEAD').trim();
const hashOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);
const memoryNow = Object.fromEntries(
    (existsSync(memoryDir) ? readdirSync(memoryDir) : [])
        .filter((file) => file.endsWith('.md'))
        .map((file) => [file, hashOf(join(memoryDir, file))]),
);
const mark = existsSync(markFile) ? JSON.parse(readFileSync(markFile, 'utf8')) : null;

if (args.has('--mark')) {
    const marked = { commit: head, at: new Date().toISOString(), memory: memoryNow };
    writeFileSync(markFile, JSON.stringify(marked, null, 4) + '\n');
    console.log(`marked at ${head}; ${Object.keys(memoryNow).length} memory files`);
    process.exit(0);
}

const scope = SCOPE.join(' ');
const indent = (text) =>
    text
        .split('\n')
        .map((line) => '  ' + line)
        .join('\n');
console.log(`memory folder: ${memoryDir}`);
if (!mark || args.has('--all')) {
    console.log(mark ? 'full sweep (--all):' : 'no mark yet: full sweep. Everything in scope:');
    console.log(indent(run(`git ls-files ${scope}`).trim()));
    console.log(
        indent(
            Object.keys(memoryNow)
                .map((file) => 'memory/' + file)
                .join('\n'),
        ),
    );
    process.exit(0);
}

console.log(
    `changes since the last housekeeping (${mark.commit}, ${mark.at.slice(0, 16)}) up to ${head}:`,
);
const committed = run(`git diff --stat=200 ${mark.commit} -- ${scope}`).trim();
console.log(committed ? indent(committed) : "  (no changes in the repo's instruction files)");
const memoryChanged = [
    ...Object.keys(memoryNow)
        .filter((file) => !(file in mark.memory))
        .map((file) => `  memory/${file} (new)`),
    ...Object.keys(memoryNow)
        .filter((file) => file in mark.memory && mark.memory[file] !== memoryNow[file])
        .map((file) => `  memory/${file} (changed)`),
    ...Object.keys(mark.memory)
        .filter((file) => !(file in memoryNow))
        .map((file) => `  memory/${file} (deleted)`),
];
console.log(memoryChanged.length ? memoryChanged.join('\n') : '  (no memory changes)');
if (args.has('--diff') && committed) console.log('\n' + run(`git diff ${mark.commit} -- ${scope}`));
if (args.has('--diff') && memoryChanged.length)
    console.log('\n(memory is outside git: read the changed memory files whole)');
