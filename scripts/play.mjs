// Plays a commit of the game as it is, while others change the code: nothing restarts or reloads.
// It checks the commit out in a worktree next to this one, builds the client once and runs the
// server without watching. Usage: npm run play -- [commit or branch, default this branch's last]
// [--host] [--load <report folder>] [--rift-level <number>] [--level <number>], as for `npm run dev`.
// Uncommitted changes are never in it.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const CLIENT_PORT = 3100;
const SERVER_PORT = 7778;
/** Where servers listen that can't be told another port: commits from before `--port`. */
const OLD_SERVER_PORT = 7777;
const here = resolve(import.meta.dirname, '..');
const place = resolve(here, '..', 'entailorment-play');

const args = process.argv.slice(2);
const host = args.includes('--host');
const loadAt = args.indexOf('--load');
const load = loadAt === -1 ? undefined : resolve(args[loadAt + 1] ?? '');
/** Options for the server alone, passed on as they are, each with the value after it. */
const LEVELS = ['--rift-level', '--level'];
const levelArgs = LEVELS.flatMap((option) => {
    const at = args.indexOf(option);
    return at === -1 || args[at + 1] === undefined ? [] : [option, args[at + 1]];
});
/** Whether it is the value of an option, rather than the commit. */
const isValue = (at) => (loadAt !== -1 && at === loadAt + 1) || LEVELS.includes(args[at - 1]);
const ref = args.find((arg, at) => !arg.startsWith('--') && !isValue(at)) ?? 'HEAD';

const git = (...rest) => execFileSync('git', rest, { cwd: here, encoding: 'utf8' }).trim();
const commit = git('rev-parse', '--verify', `${ref}^{commit}`);
if (existsSync(place)) {
    execFileSync('git', ['checkout', '--detach', '--force', commit], {
        cwd: place,
        stdio: 'ignore',
    });
} else {
    git('worktree', 'add', '--detach', place, commit);
}
// The same packages, and reports and stats land where the other tools look for them.
for (const name of ['node_modules', 'logs']) {
    if (!existsSync(join(place, name))) symlinkSync(join(here, name), join(place, name));
}
console.log(`Playing ${git('log', '-1', '--format=%h %s', commit)}`);

execFileSync('node_modules/.bin/rsbuild', ['build'], { cwd: place, stdio: 'ignore' });

// Commits from before `--port` listen where `npm run dev` does, so only one of them can run.
const knowsPort = readFileSync(join(place, 'src/server/main.ts'), 'utf8').includes("'--port'");
const serverPort = knowsPort ? SERVER_PORT : OLD_SERVER_PORT;
if (!knowsPort)
    console.log(`This commit's server only listens on ${OLD_SERVER_PORT}: stop npm run dev first.`);

const dist = join(place, 'dist');
const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.glb': 'model/gltf-binary',
    '.wasm': 'application/wasm',
};
// Points the page at this server rather than the usual one.
const config = `<script>window.gameConfig = { server: 'ws://' + location.hostname + ':${serverPort}' };</script>`;
const page = readFileSync(join(dist, 'index.html'), 'utf8').replace('<head>', `<head>${config}`);
const client = createServer((request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname));
    const file = join(dist, path);
    if (path === '/' || !file.startsWith(dist) || !existsSync(file) || extname(file) === '') {
        response.writeHead(200, { 'content-type': 'text/html' }).end(page);
        return;
    }
    const type = types[extname(file)] ?? 'application/octet-stream';
    response.writeHead(200, { 'content-type': type }).end(readFileSync(file));
});
client.listen(CLIENT_PORT, host ? '0.0.0.0' : 'localhost');

const server = spawn(
    process.execPath,
    [
        'src/server/main.ts',
        ...(knowsPort ? ['--port', String(SERVER_PORT)] : []),
        ...(host ? ['--host'] : []),
        ...(load ? ['--load', load] : []),
        ...levelArgs,
    ],
    { cwd: place, stdio: 'inherit' },
);
console.log(`Open http://localhost:${CLIENT_PORT}`);

const stop = () => {
    server.kill();
    client.close();
};
server.on('exit', () => client.close());
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
