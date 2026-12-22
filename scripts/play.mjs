// Plays a commit of the game as it is, while others change the code: nothing restarts or reloads.
// It checks the commit out in a worktree next to this one, builds the client once and runs the
// server without watching. Usage: npm run play -- [commit or branch, default this branch's last]
// [--host] [--load <report folder>]. Uncommitted changes are never in it.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const CLIENT_PORT = 3100;
const SERVER_PORT = 7778;
const here = resolve(import.meta.dirname, '..');
const place = resolve(here, '..', 'entailorment-play');

const args = process.argv.slice(2);
const host = args.includes('--host');
const loadAt = args.indexOf('--load');
const load = loadAt === -1 ? undefined : resolve(args[loadAt + 1] ?? '');
const isLoaded = (at) => loadAt !== -1 && at === loadAt + 1;
const ref = args.find((arg, at) => !arg.startsWith('--') && !isLoaded(at)) ?? 'HEAD';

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
const config = `<script>window.gameConfig = { server: 'ws://' + location.hostname + ':${SERVER_PORT}' };</script>`;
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
        '--port',
        String(SERVER_PORT),
        ...(host ? ['--host'] : []),
        ...(load ? ['--load', load] : []),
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
