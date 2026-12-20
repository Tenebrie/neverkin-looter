// Runs the game server and the client together. Both restart or reload when code changes.
// Pass --host to let others on your network join.
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const children = [
    spawn(process.execPath, ['--watch', '--watch-preserve-output', 'src/server/main.ts', ...args], {
        stdio: 'inherit',
    }),
    spawn('node_modules/.bin/rsbuild', ['dev', ...args], { stdio: 'inherit' }),
];

const stop = () => children.forEach((child) => child.kill());
for (const child of children) child.on('exit', stop);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
