// Draws bodies close up, without the game: whole from all sides and from the game's camera, running, striking,
// riding, their head and their feet, and as black outlines.
//   npm run bodies:sheet -- birdDancer,dancer --out logs/bodies.png [--weapon sword]
//   npm run bodies:sheet -- birdWarden --wears longCoat+starSkirt,gown --only side,running
//   npm run bodies:sheet -- witch --only riding --commit main     as it was there
// Bodies are names of models, such as witchMan, or birdDancer:lifelike for a bird with the other kind of eyes, and weapons those in WEAPON_NAMES of src/sim/models.ts. `--wears` takes
// names of garments, hats and outfits, such as weldersOutfit, here one body in a coat and a skirt and another in a gown, and `--only` some of the pictures.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { serveMovePage } from './movePageServer.mjs';
import { unpackGame } from './unpackGame.ts';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        out: { type: 'string', default: 'logs/bodies.png' },
        weapon: { type: 'string' },
        wears: { type: 'string' },
        only: { type: 'string' },
        commit: { type: 'string' },
    },
});
const bodies = positionals.flatMap((names) => names.split(','));
if (bodies.length === 0) {
    console.error('Usage: npm run bodies:sheet -- <bodies>, see scripts/bodySheet.mjs.');
    process.exit(2);
}

/** Where the game's files are, if not here. */
const old = values.commit ? unpackGame(values.commit) : undefined;
const server = await serveMovePage('bodySheetPage.mjs', old ? { gameFolder: old.folder } : {});
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
    const page = await browser.newPage({ viewport: { width: 2470, height: 900 } });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.goto(server.url);
    await page.waitForFunction(() => window.movePage, undefined, { timeout: 60_000 });
    const drawn = [];
    const outfits = values.wears?.split(',') ?? [''];
    for (const body of bodies)
        for (const outfit of outfits) {
            const wears = outfit.split('+').filter((name) => name !== '');
            const { weapon, only } = values;
            const wanted = { body, weapon, wears, only: only?.split(',') };
            const pictures = await page.evaluate((one) => window.movePage.drawBody(one), wanted);
            drawn.push({ body: [body, ...wears].join(', '), pictures });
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
    old?.remove();
}
if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
}
