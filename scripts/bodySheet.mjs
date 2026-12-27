// Draws bodies close up, without the game: whole from three sides, running, their face and their feet.
//   npm run bodies:sheet -- birdDancer,dancer --out logs/bodies.png [--weapon sword]
// Bodies are names of models, such as witchMan, and weapons those in WEAPON_NAMES of src/sim/models.ts.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { serveMovePage } from './movePageServer.mjs';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string', default: 'logs/bodies.png' }, weapon: { type: 'string' } },
});
const bodies = positionals.flatMap((names) => names.split(','));
if (bodies.length === 0) {
    console.error('Usage: npm run bodies:sheet -- <bodies>, see scripts/bodySheet.mjs.');
    process.exit(2);
}

const server = await serveMovePage('bodySheetPage.mjs');
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
    const page = await browser.newPage({ viewport: { width: 1660, height: 900 } });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.goto(server.url);
    await page.waitForFunction(() => window.movePage, undefined, { timeout: 60_000 });
    const drawn = [];
    for (const body of bodies) {
        const wanted = { body, ...(values.weapon && { weapon: values.weapon }) };
        const pictures = await page.evaluate((one) => window.movePage.drawBody(one), wanted);
        drawn.push({ body, pictures });
    }
    const sheet = drawn.map(
        ({ body, pictures }) =>
            `<h2>${body}</h2><div>${pictures.map(({ name, picture }) => `<figure><img src="${picture}"><figcaption>${name}</figcaption></figure>`).join('')}</div>`,
    );
    await page.setContent(
        `<style>body{background:#18211f;color:#ccd;font:14px sans-serif;margin:16px}div{display:flex;flex-wrap:wrap;gap:6px}figure{margin:0}</style>${sheet.join('')}`,
    );
    mkdirSync(dirname(resolve(values.out)), { recursive: true });
    await page.screenshot({ path: values.out, fullPage: true });
    console.log(values.out);
} finally {
    await browser.close();
    server.close();
}
if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
}
