// Runs the game server and the client together. Both restart or reload when code changes.
// Pass --host to let others on your network join, --load and a report's folder to play its
// world again (one from the item workshop has none), --rift-level 3 to go on as if all rifts below that level were completed, and --level 3 for the level that
// new players start at.
//
// The game is saved in `saves/dev.json` of the main checkout, or in the file given with --save, and
// goes on from there. A report that is loaded neither reads nor changes it.
//
// The card game of the bartender runs beside it, if it is there, see `cardGame.ts`.
//
// Bought sounds are made ready by the build, see `soundFolder.ts`. New ones need a restart.
import { spawn } from 'node:child_process';
import { createCardGate, serveCardGate } from './cardGate.ts';
import { startCardGame } from './cardGame.ts';
import { getSaveFile } from './saveFolder.ts';

const args = process.argv.slice(2);
// Only the server knows what to do with these, and each takes the value after it.
const SERVER_ONLY = ['--load', '--rift-level', '--level', '--save'];
const clientArgs = args.filter(
    (arg, at) => !SERVER_ONLY.includes(arg) && !SERVER_ONLY.includes(args[at - 1]),
);
const keepsOwn = args.includes('--save') || args.includes('--load');
const saveArgs = keepsOwn ? [] : ['--save', getSaveFile('dev')];
const serverArgs = [...saveArgs, ...args];
const save = serverArgs.includes('--save')
    ? serverArgs[serverArgs.indexOf('--save') + 1]
    : undefined;
const cards = await startCardGame(save);
const cardGate = await serveCardGate(createCardGate(() => cards?.port));
const children = [
    spawn(
        process.execPath,
        [
            ...['--watch', '--watch-preserve-output', 'src/server/main.ts', '--terminal'],
            ...serverArgs,
        ],
        { stdio: 'inherit' },
    ),
    spawn('node_modules/.bin/rsbuild', ['dev', ...clientArgs], {
        stdio: 'inherit',
        env: { ...process.env, CARD_GATE_PORT: String(cardGate.port) },
    }),
];

const stop = () => {
    children.forEach((child) => child.kill());
    cards?.stop();
    cardGate.close();
};
for (const child of children) child.on('exit', stop);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
