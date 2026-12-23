import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { answerFile } from './buildFiles.ts';

let folder = '';
let server: Server;

beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'build-files-'));
    server = createServer((request, response) =>
        answerFile(request, response, join(folder, request.url ?? '')),
    );
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
});
afterEach(() => {
    server.close();
    rmSync(folder, { recursive: true });
});

const ask = (known?: string) => {
    const { port } = server.address() as AddressInfo;
    const headers: Record<string, string> = known === undefined ? {} : { 'if-none-match': known };
    return fetch(`http://127.0.0.1:${port}/rat.glb`, { headers });
};
const write = (text: string) => writeFileSync(join(folder, 'rat.glb'), text);

it('sends a file once, and again only when it has changed', async () => {
    write('a rat');
    const first = await ask();
    expect(first.status).toBe(200);
    expect(first.headers.get('content-type')).toBe('model/gltf-binary');
    expect(await first.text()).toBe('a rat');
    // Without it, browsers may not ask again, and show the model of another build.
    expect(first.headers.get('cache-control')).toBe('no-cache');
    const tag = first.headers.get('etag') ?? '';

    // As another build does, which copies it anew.
    write('a rat');
    const second = await ask(tag);
    expect(second.status).toBe(304);
    expect(await second.text()).toBe('');

    write('a wolf');
    const third = await ask(tag);
    expect(third.status).toBe(200);
    expect(await third.text()).toBe('a wolf');
});
