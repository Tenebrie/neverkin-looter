import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { ServerMessage } from '../net/protocol.ts';

// The real server in a process of its own, stopped as `npm run play` and `npm run dev` stop it.

const main = resolve(import.meta.dirname, 'main.ts');
const character = { name: 'Wren', class: 'hexdealer', body: 'human', gender: 'female' };
let folder: string;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'stopping-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

it.each(['SIGTERM', 'SIGINT'] as const)('saves when it is stopped by %s', async (signal) => {
    const path = join(folder, 'saves/play.json');
    const args = [main, '--port', '0', '--terminal', '--save', path];
    // Its logs go to the folder too.
    const child = spawn(process.execPath, args, { cwd: folder });
    try {
        const port = await new Promise<string>((found, fail) => {
            let printed = '';
            const hear = (data: Buffer) => {
                printed += data.toString();
                const [, listening] = /listening on \S+:(\d+)/.exec(printed) ?? [];
                if (listening !== undefined) found(listening);
            };
            child.stdout.on('data', hear);
            child.stderr.on('data', hear);
            child.on('exit', () => fail(new Error(printed)));
        });
        const socket = new WebSocket(`ws://localhost:${port}/?player=someone`);
        await new Promise<void>((done) => {
            socket.on('message', (data, isBinary) => {
                if (isBinary) return;
                const message = JSON.parse((data as Buffer).toString()) as ServerMessage;
                const command = { type: 'command', id: 1, line: 'level 2', aim: { x: 0, y: 0 } };
                if (message.type === 'characters')
                    socket.send(JSON.stringify({ type: 'create', character }));
                if (message.type === 'welcome') socket.send(JSON.stringify(command));
                if (message.type === 'answer') done();
            });
        });
        child.kill(signal);
        await once(child, 'exit');
        const { players } = JSON.parse(readFileSync(path, 'utf8')) as {
            players: { key: string; characters: { experience: number }[] }[];
        };
        expect(players).toMatchObject([{ key: 'someone', characters: [character] }]);
        expect(players[0]?.characters[0]?.experience).toBeGreaterThan(0);
    } finally {
        child.kill('SIGKILL');
    }
});
