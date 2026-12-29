// Runs something on the user's other computer, with the code as it is here, committed or not.
//   npm run remote -- npm run test:game
//   npm run remote -- npx playwright test briar --workers 6
// Copies what changed over SSH, runs the command there and shows what it says, and ends as it ended. What git
// ignores stays here, such as characters, keys and sounds. `remoteBox.sh` keeps the command to its folder there.
// Whole checks wait for each other.
//
// The address is in ~/.ssh/entailorment_pc.conf and not in the repository: an SSH configuration for the host
// `entailorment-pc`. Without that file, or when that computer doesn't answer, it says so and ends with 3.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const CONFIG = join(homedir(), '.ssh/entailorment_pc.conf');
const HOST = 'entailorment-pc';
/** In the home folder there. Everything stays inside. */
const FOLDER = 'entailorment-agent';
const NOT_THERE = 3;

const command = process.argv.slice(2);
if (command.length === 0) {
    console.error('Say what to run there, such as: npm run remote -- npm run test:game');
    process.exit(2);
}
const root = resolve(import.meta.dirname, '..');
const name = basename(root);
// It becomes part of a path in which files are deleted.
if (!/^[a-z][\w-]*$/i.test(name)) throw new Error(`Can't copy a folder called ${name}`);

// Only errors, as ssh otherwise says the address when it closes a connection.
// A connection that is lost ends within a minute, rather than being waited for forever.
const alive = ['-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=4'];
const quiet = ['-o', 'LogLevel=ERROR', ...alive];
const ssh = (...args) =>
    spawnSync('ssh', ['-F', CONFIG, ...quiet, ...args], { stdio: 'inherit' }).status;
const checkout = `${FOLDER}/checkouts/${name}`;
if (!existsSync(CONFIG) || ssh(HOST, `mkdir -p ${checkout}`) !== 0) {
    console.error('The other computer is not there. Run it here instead.');
    process.exit(NOT_THERE);
}

const ignored = readFileSync(join(root, '.gitignore'), 'utf8')
    .split('\n')
    .filter((line) => line && !line.startsWith('#'));
const copy = (from, to, ...options) => {
    const args = ['-a', '-e', `ssh -F ${CONFIG}`, ...options, from, `${HOST}:${to}`];
    const { status } = spawnSync('rsync', args, { stdio: 'inherit' });
    if (status !== 0) throw new Error(`Copying ${from} failed`);
};
const excluded = ['.git', ...ignored].map((pattern) => `--exclude=${pattern}`);
copy(`${root}/`, `${checkout}/`, '--delete', ...excluded);
// A worktree has only a pointer to the history, which means nothing there.
const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' }).stdout.trim();
copy(`${resolve(root, git('rev-parse', '--git-common-dir'))}/`, `${checkout}/.git/`, '--delete');
copy(join(root, 'scripts/remoteBox.sh'), `${FOLDER}/`);

const quote = (word) => `'${word.replaceAll("'", `'\\''`)}'`;
// With a terminal of its own, the command there ends when this one is stopped.
process.exit(
    ssh('-tt', HOST, [`${FOLDER}/remoteBox.sh`, name, ...command].map(quote).join(' ')) ?? 1,
);
