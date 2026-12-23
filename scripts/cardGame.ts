import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { basename, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { getMainCheckout } from './mainCheckout.ts';

// The card game that the bartender plays. It is a game of its own, by the same author, in a folder next to
// this one: its cards and pictures belong to others, so nothing of it is ever part of this repository.
// Without the folder, everything else works as usual.

const run = promisify(execFile);

const getFreePort = () =>
    new Promise<number>((resolvePort, reject) => {
        const probe = createServer();
        probe.once('error', reject).listen(0, '127.0.0.1', () => {
            const { port } = probe.address() as AddressInfo;
            probe.close(() => resolvePort(port));
        });
    });

/**
 * Builds and starts the card game, if it is there. It ends when we do, however that happens. Decks belong
 * to a save, as characters do, and without one to a game that isn't saved. Only one server can have them
 * open, and a second one stops by itself. What it says goes to `logs/cards-<save>.log`.
 *
 * `CARD_GAME` names another folder of the card game, to try it without touching the one that is played.
 */
export async function startCardGame(
    save: string | undefined,
): Promise<{ port: number; stop: () => void } | undefined> {
    const name = save === undefined ? 'unsaved' : basename(save, '.json');
    const main = getMainCheckout();
    const folder = resolve(process.env.CARD_GAME ?? join(main, '..', 'imbalance-game'));
    if (!existsSync(join(folder, 'node_modules'))) return undefined;
    try {
        await run('npm', ['run', '-s', 'build:hosted'], { cwd: folder });
    } catch (error) {
        console.warn('The card game doesn’t build, so there is none:', error);
        return undefined;
    }
    const port = await getFreePort();
    mkdirSync(join(main, 'logs'), { recursive: true });
    const log = openSync(join(main, 'logs', `cards-${name}.log`), 'w');
    const child = spawn(process.execPath, ['--import', 'tsx', 'services/gaia/src/app.ts'], {
        cwd: folder,
        // It notices by the channel to us that we are gone.
        stdio: ['ignore', log, log, 'ipc'],
        env: {
            ...process.env,
            PORT: String(port),
            HOST: '127.0.0.1',
            DATA_DIR: join(folder, 'data', name),
            CLIENT_BUILD: 'dist-hosted',
            KEEP_GUESTS: '1',
        },
    });
    let isStopping = false;
    child.on('exit', (code) => {
        if (!isStopping)
            console.warn(`The card game stopped (${code}), see logs/cards-${name}.log`);
    });
    return {
        port,
        stop() {
            isStopping = true;
            child.kill();
        },
    };
}
