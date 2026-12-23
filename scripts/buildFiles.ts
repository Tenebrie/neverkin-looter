import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname } from 'node:path';

const TYPES: Readonly<Record<string, string>> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.glb': 'model/gltf-binary',
    '.wasm': 'application/wasm',
    '.wav': 'audio/wav',
    '.woff2': 'font/woff2',
};

/**
 * Answers with a file of a build, or only says that the browser's copy is still right. Browsers keep the
 * files but ask every time, as another build has other files at the same addresses. What marks a file is
 * its content, so that a copy stays right across builds that didn't change it.
 */
export function answerFile(
    { headers }: Pick<IncomingMessage, 'headers'>,
    response: ServerResponse,
    file: string,
): void {
    const content = readFileSync(file);
    const etag = `"${createHash('sha1').update(content).digest('base64url')}"`;
    const kept = { etag, 'cache-control': 'no-cache' };
    const known = headers['if-none-match']?.split(',').map((tag) => tag.trim().replace(/^W\//, ''));
    if (known?.includes(etag)) {
        response.writeHead(304, kept).end();
        return;
    }
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    response.writeHead(200, { ...kept, 'content-type': type }).end(content);
}
