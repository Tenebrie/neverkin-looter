// Runs the game server and the client together. Both restart or reload when code changes.
// Pass --host to let others on your network join, --load and a report's folder to play its
// world again, --rift-level 3 to have rifts open up to that level, and --level 3 for the level that
// new players start at.
//
// The game is saved in `saves/dev.json` of the main checkout, or in the file given with --save, and
// goes on from there. A report that is loaded neither reads nor changes it.
//
// Bought sounds are made ready first, see `soundFolder.ts`. New ones need a restart.
import { spawn } from 'node:child_process';
import { getSaveFile } from './saveFolder.ts';
import { prepareGameSounds } from './soundFolder.ts';

const args = process.argv.slice(2);
// Only the server knows what to do with these, and each takes the value after it.
const SERVER_ONLY = ['--load', '--rift-level', '--level', '--save'];
const clientArgs = args.filter(
    (arg, at) => !SERVER_ONLY.includes(arg) && !SERVER_ONLY.includes(args[at - 1]),
);
const keepsOwn = args.includes('--save') || args.includes('--load');
const saveArgs = keepsOwn ? [] : ['--save', getSaveFile('dev')];
// Before the client is built, which has to know which sounds there are.
prepareGameSounds();
const children = [
    spawn(
        process.execPath,
        [
            ...['--watch', '--watch-preserve-output', 'src/server/main.ts', '--terminal'],
            ...[...saveArgs, ...args],
        ],
        { stdio: 'inherit' },
    ),
    spawn('node_modules/.bin/rsbuild', ['dev', ...clientArgs], { stdio: 'inherit' }),
];

const stop = () => children.forEach((child) => child.kill());
for (const child of children) child.on('exit', stop);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
