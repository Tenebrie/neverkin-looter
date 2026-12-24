// Draws how bodies move: for every combination of the given moves, weapons and bodies a strip of eight
// moments, from the side and from the game's own camera.
//   npm run moves:sheet -- slash,thrust --weapons sword,spear --bodies dancer,dryad
//   npm run moves:sheet -- backslash --weapons sword --from slash      one move after another
//   npm run moves:sheet -- thrust --from pirouette:0.2                interrupted at that moment
//   npm run moves:sheet -- slash --weapons sword --from run           out of a run
//   npm run moves:sheet -- slash --weapons sword --running            while running
//   npm run moves:sheet -- lash --commit main --out logs/moves/before.png     as it was there
// Weapons are the names in WEAPON_NAMES of src/sim/models.ts, or none, which is the default. Two of them
// are written as sword+handgun. Bodies are names of models, such as witchMan. `--lasts 0.05,0.13` is how
// many seconds the wind-up and the recovery take, for how it looks at a higher attack speed.
//
// Under each moment is its progress: -1 is where the move begins, 0 where it hits and 1 where it ends.
// The page runs the game's own files, which a small server here only strips of their types. It has no
// fixed port and writes nothing but its picture, so several can run at once, each with its own `--out`.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { parseMoveSheetArgs } from './moveSheetInputs.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = join(ROOT, 'scripts/moveSheetPage.mjs');

let args;
try {
    args = parseMoveSheetArgs(process.argv.slice(2));
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(2);
}

/** Where the game's files are: here, or unpacked from a commit. */
const old = args.commit ? mkdtempSync(join(tmpdir(), 'moves-')) : undefined;
if (old) {
    const archive = execFileSync('git', ['archive', args.commit, 'src'], {
        cwd: ROOT,
        maxBuffer: 1e9,
    });
    execFileSync('tar', ['-x', '-C', old], { input: archive });
}

const html = `<!doctype html>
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
    window.moveSheet = await import('/page.mjs');
</script>`;

const FOLDERS = [
    ['/src/', join(old ?? ROOT, 'src')],
    ['/three/', join(ROOT, 'node_modules/three')],
];
/** The text of a file that the page asks for, as JavaScript. */
const read = (url) => {
    if (url === '/page.mjs') return readFileSync(PAGE, 'utf8');
    for (const [start, folder] of FOLDERS) {
        if (!url.startsWith(start)) continue;
        const path = resolve(folder, decodeURIComponent(url.slice(start.length)));
        if (!path.startsWith(folder + sep)) return undefined;
        const text = readFileSync(path, 'utf8');
        return extname(path) === '.ts' ? stripTypeScriptTypes(text) : text;
    }
    return undefined;
};
const server = createServer((request, response) => {
    const url = request.url ?? '/';
    if (url === '/') return response.writeHead(200, { 'content-type': 'text/html' }).end(html);
    if (url === '/favicon.ico') return response.writeHead(204).end();
    try {
        const text = read(url);
        if (text === undefined) return response.writeHead(404).end();
        return response.writeHead(200, { 'content-type': 'text/javascript' }).end(text);
    } catch (error) {
        console.error(`${url}: ${error instanceof Error ? error.message : error}`);
        return response.writeHead(404).end();
    }
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));

const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.moveSheet, undefined, { timeout: 60_000 });
    const drawn = [];
    for (const row of args.rows)
        drawn.push({ row, ...(await page.evaluate((one) => window.moveSheet.drawMove(one), row)) });
    await page.setContent(createSheet(drawn));
    mkdirSync(dirname(resolve(args.out)), { recursive: true });
    await page.screenshot({ path: args.out, fullPage: true });
} catch (error) {
    errors.push(error instanceof Error ? error.message : `${error}`);
} finally {
    await browser.close();
    server.close();
    if (old) rmSync(old, { recursive: true, force: true });
}
if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
}
console.log(args.out);

/** The sheet: for each combination its name, its strip from the side and the one from the game's camera. */
function createSheet(drawn) {
    const strip = ({ row, captions, pictures }) => `
        <section>
            <h2>${row.label}</h2>
            ${pictures.map((picture) => `<img src="${picture}">`).join('')}
            <p>${captions.map((caption) => `<span>${caption}</span>`).join('')}</p>
        </section>`;
    return `<style>
        body { margin: 0; padding: 12px; background: #17241f; font: 13px sans-serif; color: #dde;
            width: max-content; }
        section { margin-bottom: 14px; }
        h2 { margin: 0 0 4px; font-size: 14px; }
        img { display: block; }
        p { display: flex; margin: 2px 0 0; color: #9ab; font-size: 11px; }
        span { flex: 1; text-align: center; }
    </style>${drawn.map(strip).join('')}`;
}
