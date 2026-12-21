// Draws 3D model files the way the game would light and shade them, to judge generated models
// before they go into the game, and looks for the mistakes in their meshes.
//   node scripts/modelSheet.mjs <glb files or folders> [--out logs/models/sheet.png]
//   node scripts/modelSheet.mjs <glb files or folders> --inspect [--out logs/models/inspect]
// Each model gets a row: from the game's camera angle and turned a quarter, each as delivered, with
// its own texture and smooth normals, and our way, with flat faces and the texture in a few flat
// colours like the props of src/client/render/three/. Both stand at the market stall's place in the
// town, under its lights and on its grass, scaled to a few units across.
//
// With --inspect, each model gets a sheet of its own instead, to catch what generated models get
// wrong off the game's angle: 8 views around it at eye level, 4 from low down and one each from
// above and below, each our way and as a wireframe that shows loose pieces, holes and faces inside
// out. Either way, scripts/meshReport.ts counts what is wrong with each mesh. The terminal gets its
// numbers and a verdict, and a JSON file next to each sheet gets the whole report.
//
// The drawing happens in Chrome, in scripts/modelSheetPage.mjs, which gets three.js and the models
// from a small server here.
import { createReadStream, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';
import { describeMeshReport, inspectMesh } from './meshReport.ts';
import { listModelFiles, nameInspections, parseModelSheetArgs } from './modelSheetInputs.ts';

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
const written = [];
try {
    const page = await browser.newPage({ viewport: { width: 1700, height: 900 } });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => window.modelSheet);
    const { tile, inspectionTile, wireColors } = await page.evaluate(() => ({
        tile: window.modelSheet.TILE,
        inspectionTile: window.modelSheet.INSPECTION_TILE,
        wireColors: window.modelSheet.WIRE_COLORS,
    }));
    const names = nameInspections(files);
    const rows = [];
    const reports = {};
    for (const [index, file] of files.entries()) {
        const positions = await page.evaluate(
            (url) => window.modelSheet.loadModel(url),
            `/model/${index}`,
        );
        const { report, marks } = inspectMesh(positions);
        const name = basename(file);
        console.error(describeMeshReport(name, report).join('\n'));
        if (!args.isInspection) {
            const pictures = await page.evaluate(() => window.modelSheet.drawModel());
            rows.push({ name, triangles: report.triangles, pictures });
            reports[names[index]] = report;
            continue;
        }
        const views = await page.evaluate(
            (found) => window.modelSheet.drawInspection(found),
            marks,
        );
        const out = join(args.out, names[index]);
        mkdirSync(args.out, { recursive: true });
        await page.setContent(createInspection(name, report, views, inspectionTile, wireColors));
        await page.screenshot({ path: `${out}.png`, fullPage: true });
        writeFileSync(`${out}.json`, `${JSON.stringify(report, null, 2)}\n`);
        written.push(`${out}.png`);
    }
    if (!args.isInspection) {
        await page.setContent(createSheet(rows, tile));
        mkdirSync(dirname(resolve(args.out)), { recursive: true });
        await page.screenshot({ path: args.out, fullPage: true });
        const json = args.out.replace(/(\.png)?$/i, '.json');
        writeFileSync(json, `${JSON.stringify(reports, null, 2)}\n`);
        written.push(args.out);
    }
} finally {
    await browser.close();
    server.close();
}
if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
}
console.log(written.join('\n'));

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

/**
 * An inspection's sheet: the report's numbers and verdict, the views around the model in a row, our
 * way above the wireframe, then the views from low down, above and below, and what the
 * wireframe's colours mean.
 */
function createInspection(name, report, views, tile, colors) {
    const [title, ...lines] = describeMeshReport(name, report);
    const picture = (src, caption) => `
        <figure>
            <img src="${src}" width="${tile}" height="${tile}">
            <figcaption>${caption}</figcaption>
        </figure>`;
    const rows = (part) => `
        <div>${part.map((view) => picture(view.ours, `our way · ${view.label}`)).join('')}</div>
        <div>${part.map((view) => picture(view.wire, `wireframe · ${view.label}`)).join('')}</div>`;
    const legend = [
        ['fill', 'faces'],
        ['back', 'the inside of faces, seen through a hole or past an edge'],
        ['insideOut', 'faces inside out'],
        ['loose', 'loose pieces and specks'],
        ['hidden', 'edges behind faces'],
        ['open', 'open edges'],
        ['nonManifold', 'edges of more than two faces'],
    ]
        .map(([key, meaning]) => `<span><i style="background:${colors[key]}"></i>${meaning}</span>`)
        .join('');
    return `<style>
        body { margin: 0; padding: 16px; background: #17241f; font: 14px sans-serif; color: #dde;
            width: max-content; }
        h2 { margin: 0 0 4px; font-size: 16px; }
        pre { margin: 0 0 8px; font: 13px monospace; color: #9ab; white-space: pre-wrap;
            max-width: ${tile * 8 + 64}px; }
        p { margin: 0 0 12px; color: #9ab; font-size: 12px; }
        p span { margin-right: 16px; }
        p i { display: inline-block; width: 12px; height: 12px; margin-right: 4px;
            vertical-align: -2px; border-radius: 2px; }
        div { margin-bottom: 8px; }
        div:nth-of-type(2n) { margin-bottom: 20px; }
        figure { display: inline-block; margin: 0 8px 0 0; }
        img { display: block; border-radius: 6px; }
        figcaption { margin-top: 4px; color: #9ab; font-size: 12px; }
    </style>
    <h2>${title}</h2>
    <pre>${lines.map((line) => line.trim()).join('\n')}</pre>
    <p>${legend}</p>
    ${rows(views.slice(0, 8))}
    ${rows(views.slice(8))}`;
}
