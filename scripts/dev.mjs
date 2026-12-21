// Runs the game server and the client together. Both restart or reload when code changes.
// Pass --host to let others on your network join, and --load and a report's folder to play its
// world again.
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const loadAt = args.indexOf('--load');
// Only the server knows what to do with it.
const clientArgs = loadAt === -1 ? args : args.toSpliced(loadAt, 2);
const children = [
    spawn(process.execPath, ['--watch', '--watch-preserve-output', 'src/server/main.ts', ...args], {
        stdio: 'inherit',
    }),
    spawn('node_modules/.bin/rsbuild', ['dev', ...clientArgs], { stdio: 'inherit' }),
];

const stop = () => children.forEach((child) => child.kill());
for (const child of children) child.on('exit', stop);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
