// Serves a page of scripts/ that shows how bodies move, together with the game's own files, of which it
// only strips the types. So such a page shows what the renderer does right now, and needs no build. For
// moveSheet.mjs and moveStage.mjs.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The most that the page can send at once. Pictures are the largest. */
const MOST_BYTES = 20_000_000;

const createHtml = (page) => `<!doctype html>
<meta charset="utf-8" />
<title>Moves</title>
<script type="importmap">
    {
        "imports": {
            "three": "/three/build/three.webgpu.js",
            "three/webgpu": "/three/build/three.webgpu.js",
            "three/tsl": "/three/build/three.tsl.js",
            "three/examples/": "/three/examples/"
        }
    }
</script>
<script type="module">
    window.movePage = await import('/scripts/${page}');
</script>`;

/** Unpacks the game as it was in a commit, for `gameFolder` below, and returns where, and how to throw that away. */
export function unpackGame(commit) {
    const folder = mkdtempSync(join(tmpdir(), 'moves-'));
    const archive = execFileSync('git', ['archive', commit, 'src'], { cwd: ROOT, maxBuffer: 1e9 });
    execFileSync('tar', ['-x', '-C', folder], { input: archive });
    return { folder, remove: () => rmSync(folder, { recursive: true, force: true }) };
}

/**
 * Starts a server for a page, which is a file in scripts/, on this computer only. Its module is
 * `window.movePage` once it has loaded. `gameFolder` has the game's `src`, if that isn't this one's. `asks` has what else
 * the page can ask for, such as `PUT /times`: each gets what was sent, and throws if that is wrong.
 */
export async function serveMovePage(page, { gameFolder = ROOT, port = 0, asks = {} } = {}) {
    const folders = [
        ['/src/', join(gameFolder, 'src')],
        ['/three/', join(ROOT, 'node_modules/three')],
    ];
    /** The text of a file that the page asks for, as JavaScript. */
    const read = (url) => {
        if (/^\/scripts\/(move|body)\w+Page\.mjs$|^\/scripts\/moveScene\.mjs$/.test(url))
            return readFileSync(join(ROOT, url), 'utf8');
        for (const [start, folder] of folders) {
            if (!url.startsWith(start)) continue;
            const path = resolve(folder, decodeURIComponent(url.slice(start.length)));
            if (!path.startsWith(folder + sep)) return undefined;
            const text = readFileSync(path, 'utf8');
            return extname(path) === '.ts' ? stripTypeScriptTypes(text) : text;
        }
        return undefined;
    };
    /** Answers what the page asks for besides files, in JSON both ways. */
    const answer = async (ask, request, response) => {
        // Other pages in the browser can't send this type without permission.
        if (request.method !== 'GET' && request.headers['content-type'] !== 'application/json')
            return response.writeHead(415).end();
        const parts = [];
        let size = 0;
        for await (const part of request) {
            size += part.length;
            if (size > MOST_BYTES) return response.writeHead(413).end();
            parts.push(part);
        }
        const body = size > 0 ? JSON.parse(Buffer.concat(parts).toString()) : undefined;
        const type = { 'content-type': 'application/json', 'cache-control': 'no-store' };
        return response.writeHead(200, type).end(JSON.stringify(ask(body) ?? null));
    };
    const server = createServer((request, response) => {
        const [url = '/'] = (request.url ?? '/').split('?');
        if (url === '/')
            return response.writeHead(200, { 'content-type': 'text/html' }).end(createHtml(page));
        const ask = asks[`${request.method} ${url}`];
        if (ask)
            return void answer(ask, request, response).catch((error) => {
                console.error(`${request.method} ${url}: ${error.message}`);
                response.writeHead(400).end();
            });
        if (url === '/favicon.ico') return response.writeHead(204).end();
        try {
            const text = read(url);
            if (text === undefined) return response.writeHead(404).end();
            const type = { 'content-type': 'text/javascript', 'cache-control': 'no-store' };
            return response.writeHead(200, type).end(text);
        } catch (error) {
            console.error(`${url}: ${error instanceof Error ? error.message : error}`);
            return response.writeHead(404).end();
        }
    });
    await new Promise((ready, fail) => {
        server.once('error', fail);
        server.listen(port, '127.0.0.1', ready);
    });
    return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}
