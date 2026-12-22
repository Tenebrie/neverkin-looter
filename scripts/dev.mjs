// Runs the game server and the client together. Both restart or reload when code changes.
// Pass --host to let others on your network join, --load and a report's folder to play its
// world again, --rift-level 3 to have rifts open up to that level, and --level 3 for the level that
// new players start at.
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
// Only the server knows what to do with these, and each takes the value after it.
const SERVER_ONLY = ['--load', '--rift-level', '--level'];
const clientArgs = args.filter(
    (arg, at) => !SERVER_ONLY.includes(arg) && !SERVER_ONLY.includes(args[at - 1]),
);
const children = [
    spawn(
        process.execPath,
        ['--watch', '--watch-preserve-output', 'src/server/main.ts', '--terminal', ...args],
        { stdio: 'inherit' },
    ),
    spawn('node_modules/.bin/rsbuild', ['dev', ...clientArgs], { stdio: 'inherit' }),
];

const stop = () => children.forEach((child) => child.kill());
for (const child of children) child.on('exit', stop);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
