import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { answerPile } from './pileFiles.ts';

let root = '';
let server: Server;

beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), 'pile-files-'));
    mkdirSync(join(root, 'pile'));
    writeFileSync(join(root, 'pile/pile.json'), '[]');
    writeFileSync(join(root, 'pile/hit-a.wav'), 'a hit');
    writeFileSync(join(root, 'pile/prepared.json'), 'a secret');
    writeFileSync(join(root, 'secret-a.wav'), 'a secret');
    server = createServer((request, response) => {
        if (!answerPile(request, response, join(root, 'pile'))) response.end('the game');
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
});
afterEach(() => {
    server.close();
    rmSync(root, { recursive: true });
});

const ask = async (path: string) => {
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    return response.ok ? response.text() : response.status;
};

it('answers with the sounds of the pile and the list of them, and leaves the rest to others', async () => {
    expect(await ask('/sounds/pile/pile.json')).toBe('[]');
    expect(await ask('/sounds/pile/hit-a.wav')).toBe('a hit');
    expect(await ask('/sounds/hit-a.wav')).toBe('the game');
    expect(await ask('/sounds')).toBe('the game');
});

it('has nothing else, whatever is asked for', async () => {
    const wrong = ['hit-b.wav', 'prepared.json', '..%2Fsecret-a.wav', '%2e%2e%2fsecret-a.wav', ''];
    for (const name of wrong) expect(await ask(`/sounds/pile/${name}`)).toBe(404);
});
