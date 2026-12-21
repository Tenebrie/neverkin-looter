// Draws 3D model files the way the game would light and shade them, to judge generated models
// before they go into the game.
//   node scripts/modelSheet.mjs <glb files or folders> [--out logs/models/sheet.png]
// Each model gets a row: from the game's camera angle and turned a quarter, each as delivered, with
// its own texture and smooth normals, and our way, with flat faces and the texture in a few flat
// colours like the props of src/client/render/three/. Both stand at the market stall's place in the
// town, under its lights and on its grass, scaled to a few units across. The drawing happens in
// Chrome, in scripts/modelSheetPage.mjs, which gets three.js and the models from a small server
// here.
import { createReadStream, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, extname, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';
import { listModelFiles, parseModelSheetArgs } from './modelSheetInputs.ts';

const THREE_FOLDER = resolve('node_modules/three');
const PAGE = resolve('scripts/modelSheetPage.mjs');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary' };

let args;
let files;
try {
    args = parseModelSheetArgs(process.argv.slice(2));
    files = listModelFiles(args.inputs);
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(2);
}

const html = `<!doctype html>
<script type="importmap">
    {
        "imports": {
            "three": "/three/build/three.module.js",
            "three/addons/": "/three/examples/jsm/"
        }
    }
</script>
<script type="module">
    window.modelSheet = await import('/page.mjs');
</script>`;

/** The page, the page's script, three.js, and the models by their place in the list. */
const findFile = (url) => {
    if (url === '/page.mjs') return PAGE;
    const model = /^\/model\/(\d+)$/.exec(url);
    if (model) return files[Number(model[1])];
    if (url.startsWith('/three/')) {
        const path = resolve(THREE_FOLDER, `.${decodeURIComponent(url.slice('/three'.length))}`);
        if (path.startsWith(THREE_FOLDER + sep)) return path;
    }
    return undefined;
};
const server = createServer((request, response) => {
    const url = request.url ?? '/';
    if (url === '/') {
        response.writeHead(200, { 'content-type': 'text/html' }).end(html);
        return;
    }
    if (url === '/favicon.ico') {
        response.writeHead(204).end();
        return;
    }
    const path = findFile(url);
    if (!path) {
        response.writeHead(404).end();
        return;
    }
    const type = TYPES[extname(path)] ?? 'application/octet-stream';
    createReadStream(path)
        .on('error', () => response.writeHead(404).end())
        .once('open', () => response.writeHead(200, { 'content-type': type }))
        .pipe(response);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const { port } = server.address();

const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
    const page = await browser.newPage({ viewport: { width: 1700, height: 900 } });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => window.modelSheet);
    const tile = await page.evaluate(() => window.modelSheet.TILE);
    const rows = [];
    for (const [index, file] of files.entries()) {
        const drawn = await page.evaluate(
            (url) => window.modelSheet.drawModel(url),
            `/model/${index}`,
        );
        rows.push({ name: basename(file), ...drawn });
        console.error(`${basename(file)}: ${drawn.triangles} triangles`);
    }
    await page.setContent(createSheet(rows, tile));
    mkdirSync(dirname(resolve(args.out)), { recursive: true });
    await page.screenshot({ path: args.out, fullPage: true });
} finally {
    await browser.close();
    server.close();
}
if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
}
console.log(args.out);

/** The sheet: a row for each model, its two angles next to each other, each in both ways. */
function createSheet(rows, tile) {
    const picture = (src, caption) => `
        <figure>
            <img src="${src}" width="${tile}" height="${tile}">
            <figcaption>${caption}</figcaption>
        </figure>`;
    const row = ({ name, triangles, pictures: { delivered, ours } }) => `
        <section>
            <h2>${name} <span>${triangles.toLocaleString('en')} triangles</span></h2>
            ${picture(delivered[0], 'as delivered · game angle')}
            ${picture(ours[0], 'our way · game angle')}
            ${picture(delivered[1], 'as delivered · turned')}
            ${picture(ours[1], 'our way · turned')}
        </section>`;
    return `<style>
        body { margin: 0; padding: 16px; background: #17241f; font: 14px sans-serif; color: #dde;
            width: max-content; }
        section { margin-bottom: 18px; }
        h2 { margin: 0 0 6px; font-size: 16px; }
        h2 span { font-weight: normal; color: #9ab; margin-left: 8px; }
        figure { display: inline-block; margin: 0 8px 0 0; }
        figure:nth-of-type(2) { margin-right: 24px; }
        img { display: block; border-radius: 6px; }
        figcaption { margin-top: 4px; color: #9ab; font-size: 12px; }
    </style>${rows.map(row).join('')}`;
}
