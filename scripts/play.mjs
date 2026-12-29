// Plays a commit of the game as it is, while others change the code: nothing restarts or reloads.
// It checks the commit out in a worktree next to this one, builds the client once and runs the
// server without watching. Usage: npm run play -- [commit or branch, default this branch's last]
// [--host] [--load <report folder>] [--rift-level <number>] [--level <number>], as for `npm run dev`.
// Uncommitted changes are never in it.
//
// In the game's terminal, `branch <name>` switches to another one: the server asks this script,
// which builds it, starts the server again, and the pages load again by themselves. This script itself
// stays as it was started, and says no once its own code has changed, until it is started again.
//
// With --host, others on the network play over https, which their browsers need for WebGPU, see
// `playGate.ts`. The certificate is signed by this computer, so their browsers warn once. The game's
// server itself only listens on this computer.
//
// The game is saved in `saves/play.json` of the main checkout, or in the file given with --save, and
// goes on from there, also with another commit. A report that is loaded neither reads nor changes it.
//
// The card game of the bartender runs beside it, if it is there, see `cardGame.ts`.
//
// A second one can run beside the first, with a worktree and ports of its own: [--folder <path>]
// [--client-port <number>] [--server-port <number>], and a --save of its own.
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { answerFile } from './buildFiles.ts';
import { createCardGate } from './cardGate.ts';
import { startCardGame } from './cardGame.ts';
import { rememberCode } from './codeOnDisk.ts';
import { answerPile } from './pileFiles.ts';
import { createPlayBuilds, readPages } from './playBuilds.ts';
import { getAddresses, getCertificate } from './playCertificate.ts';
import { ARRIVING_SCRIPT, createGate } from './playGate.ts';
import { getSaveFile } from './saveFolder.ts';
import { PILE_FOLDER } from './soundFolder.ts';

/** Where servers listen that can't be told another port: commits from before `--port`. */
const OLD_SERVER_PORT = 7777;
/** How long a new server may take to start before it counts as broken. */
const START_MS = 20_000;
/** Said about commits from before there were saves. The save itself stays as it is. */
const NEVER_SAVES = 'is from before games were saved, so what happens in it will be lost.';
const here = resolve(import.meta.dirname, '..');
const hasNewCode = rememberCode(import.meta.filename);

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        host: { type: 'boolean', default: false },
        load: { type: 'string' },
        'rift-level': { type: 'string' },
        level: { type: 'string' },
        save: { type: 'string' },
        folder: { type: 'string', default: resolve(here, '..', 'entailorment-play') },
        'client-port': { type: 'string', default: '3100' },
        'server-port': { type: 'string', default: '7778' },
    },
});
const [clientPort, serverPort] = ['client-port', 'server-port'].map((name) => {
    const port = Number(values[name]);
    if (!Number.isInteger(port)) throw new Error(`--${name} needs a number`);
    return port;
});
/** Options for the server alone, passed on as they are. */
const levelArgs = ['rift-level', 'level'].flatMap((name) =>
    values[name] === undefined ? [] : [`--${name}`, values[name]],
);
const load = values.load === undefined ? undefined : resolve(values.load);

const save = load ? undefined : resolve(values.save ?? getSaveFile('play'));

const place = resolve(values.folder);
const builds = createPlayBuilds({ repo: here, place });

/**
 * Starts the server of what is checked out. `port` is where it listens, if it can be told. It only
 * saves if it is the one that is `played`.
 */
const startServer = (build, port, { played = true, ...options } = {}) =>
    spawn(
        process.execPath,
        [
            'src/server/main.ts',
            ...(build.knowsPort ? ['--port', String(port)] : []),
            ...(build.knowsTerminal ? ['--terminal', '--can-switch'] : []),
            ...(load ? ['--load', load] : []),
            ...(save && played && build.knowsSave ? ['--save', save] : []),
            ...levelArgs,
        ],
        { cwd: place, stdio: ['inherit', 'inherit', 'inherit', 'ipc'], ...options },
    );

/** Whether the server of what is checked out starts, tried at a free port. Says what went wrong. */
const tryServer = (build) =>
    new Promise((resolve) => {
        const child = startServer(build, 0, {
            stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
            played: false,
        });
        let printed = '';
        const finish = (problem) => {
            clearTimeout(timer);
            child.removeAllListeners();
            child.kill();
            resolve(problem);
        };
        const timer = setTimeout(() => finish('It took too long'), START_MS);
        const hear = (data) => {
            printed += data;
            if (printed.includes('listening')) finish(undefined);
        };
        child.stdout.on('data', hear);
        child.stderr.on('data', hear);
        child.on('exit', () => finish(printed.trim().split('\n').slice(-12).join('\n')));
    });

let playing;
/** What `playing` was asked for as, such as a branch, whose latest commit `reload` gets. */
let playingName = positionals[0] ?? 'HEAD';
let pages;
let server;
/** What was built, and waits for the server to say that everyone knows. */
let prepared;
let isPreparing = false;

const show = (build) => {
    playing = build;
    pages = readPages(build, ARRIVING_SCRIPT);
    console.log(`Playing ${build.title}`);
    if (save && !build.knowsSave) console.log(`It ${NEVER_SAVES}`);
};

const run = () => {
    server = startServer(playing, serverPort);
    server.on('message', (request) => void answer(server, request));
    server.on('exit', stop);
};

/** How to start this again with the same options, to play something else. */
const describeStart = (name) =>
    [
        'npm run play --',
        name,
        ...process.argv.slice(2).filter((arg) => arg !== positionals[0]),
    ].join(' ');

/** Builds what someone in the game asked for, and says no if it couldn't be played. */
const prepare = async (name = playingName, anyway = false, isReload = false) => {
    if (isPreparing || prepared) throw new Error('Another one is being built already');
    isPreparing = true;
    try {
        const found = await builds.find(name);
        if (isReload && found.commit === playing.commit)
            throw new Error(`Nothing new: you are playing the latest, ${found.title}`);
        if (!anyway && hasNewCode())
            throw new Error(
                `npm run play has changed since it was started, so it needs a restart first. Stop it where it runs, and then: ${describeStart(name)}\nTo switch all the same: branch ${name} --anyway`,
            );
        if (!found.knowsPort)
            throw new Error(`${found.title} is too old to be played beside npm run dev`);
        if (!found.knowsTerminal && !anyway)
            throw new Error(
                `${found.title} has no terminal, so you couldn't come back from inside the game, only with npm run play. To switch all the same: branch ${name} --anyway`,
            );
        const build = await builds.prepare(found, playing);
        const problem = await tryServer(build);
        if (problem !== undefined) {
            await builds.goBack(playing, build);
            throw new Error(`The server of ${found.title} doesn't start:\n${problem}`);
        }
        prepared = { ...build, name };
        return save && !build.knowsSave ? `${build.title}, which ${NEVER_SAVES}` : build.title;
    } finally {
        isPreparing = false;
    }
};

const answer = async (from, request) => {
    if (request.type === 'restart') {
        if (!prepared) return;
        const last = playing;
        // Before the old server goes, because pages load again as soon as it has.
        playingName = prepared.name;
        show(prepared);
        prepared = undefined;
        from.off('exit', stop);
        from.on('exit', () => {
            builds.discard(last);
            run();
        });
        from.kill();
        return;
    }
    const { id } = request;
    const reply = (result) => from.connected && from.send({ id, ...result });
    try {
        if (request.type === 'listBuilds') {
            const list = await builds.list();
            // The names on their own are for servers from before branches had a time.
            reply({ names: list.map(({ name }) => name), builds: list });
        } else
            reply({
                ready: await prepare(request.name, request.anyway, request.name === undefined),
            });
    } catch (error) {
        reply({ failed: error.message });
    }
};

/** The path that is asked for, or undefined if it is malformed, which anyone can send. */
const readPath = (url = '/') => {
    try {
        return normalize(decodeURIComponent(new URL(url, 'http://x').pathname));
    } catch {
        return undefined;
    }
};

const answerPage = (request, response) => {
    if (answerPile(request, response, join(place, PILE_FOLDER))) return;
    const { dist } = playing;
    const path = readPath(request.url);
    if (path === undefined) return void response.writeHead(400).end();
    const file = join(dist, path);
    if (path === '/' || !file.startsWith(dist) || !existsSync(file) || extname(file) === '') {
        // Never kept, because the next build has another one.
        const headers = { 'content-type': 'text/html', 'cache-control': 'no-store' };
        response.writeHead(200, headers).end(pages.get(path) ?? pages.get('/'));
        return;
    }
    answerFile(request, response, file);
};
const cards = await startCardGame(save);
const client = createGate({
    cards: createCardGate(() => cards?.port),
    onRequest: answerPage,
    getServerPort: () => (playing.knowsPort ? serverPort : OLD_SERVER_PORT),
    // Next to the saves, in the main checkout, so that it lasts as long as they do.
    ...(values.host && {
        certificate: getCertificate(resolve(dirname(getSaveFile('play')), '../certificate')),
    }),
});

function stop() {
    server?.kill();
    cards?.stop();
    client.close();
}

// Left over from the last time.
rmSync(join(place, 'dist'), { recursive: true, force: true });
const first = await builds.prepare(await builds.find(playingName));
if (!first.knowsPort)
    console.log(`This commit's server only listens on ${OLD_SERVER_PORT}: stop npm run dev first.`);
show(first);
client.listen(clientPort, values.host ? '0.0.0.0' : 'localhost');
run();
console.log(`Open http://localhost:${clientPort}`);
if (values.host)
    for (const address of getAddresses())
        console.log(
            `Others: https://${address}:${clientPort} (their browser warns once, as this computer signed its own certificate)`,
        );
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
