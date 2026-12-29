// Draws how bodies move: for every combination of the given moves, weapons and bodies a strip of eight
// moments, from the side, from the front and from the game's own camera.
//   npm run moves:sheet -- slash,thrust --weapons sword,spear --bodies dancer,dryad
//   npm run moves:sheet -- backslash --weapons sword --from slash      one move after another
//   npm run moves:sheet -- thrust --from pirouette:0.2                interrupted at that moment
//   npm run moves:sheet -- slash --weapons sword --from run           out of a run
//   npm run moves:sheet -- slash --weapons sword --running            while running
//   npm run moves:sheet -- overhead+overhead --weapons sword+sword    one with either hand, the right one first
//   npm run moves:sheet -- lash --commit main --out logs/moves/before.png     as it was there
//   npm run moves:sheet -- stand,run,turn --weapons spear             carried, without any move
//   npm run moves:sheet -- walk,startAndStop --every 0.05 --after 1   evenly, seconds apart, from so many seconds on
//   npm run moves:sheet -- turnAround --bodies brute --every .15      once around, as fast as it turns in the game
//   npm run moves:sheet -- run --bodies birdWarden --close            only from the hips down, to see feet on the floor
//   npm run moves:sheet -- slash,cast --arms                         only from the hips up, to see sleeves
//   npm run moves:sheet -- walk --weapons rapier --behind            from their left and from behind, to see the other arm
//   npm run moves:sheet -- run --bodies runt,brute --every 0.05       monsters by their kind, each as fast as it goes
//   npm run moves:sheet -- overhead --wears falconersOutfit             in an outfit, or in garments such as gown,strawHat
// Weapons are the names in WEAPON_NAMES of src/sim/models.ts, or none, which is the default. Two of them
// are written as sword+handgun. Bodies are names of models, such as witchMan. `--lasts 0.05,0.13` is how
// many seconds the wind-up and the recovery take, for how it looks at a higher attack speed. `--lasts 0,0.54`
// is for a move without a wind-up, such as leap, and draws all eight moments from its start on.
//
// Under each moment is its progress: -1 is where the move begins, 0 where it hits and 1 where it ends.
// It has no fixed port, see movePageServer.mjs, and writes nothing but its picture, so several can run at once, each with its own `--out`.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { serveMovePage } from './movePageServer.mjs';
import { parseMoveSheetArgs } from './moveSheetInputs.ts';
import { unpackGame } from './unpackGame.ts';

let args;
try {
    args = parseMoveSheetArgs(process.argv.slice(2));
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(2);
}

/** Where the game's files are: here, or unpacked from a commit. */
const old = args.commit ? unpackGame(args.commit) : undefined;

const server = await serveMovePage('moveSheetPage.mjs', old ? { gameFolder: old.folder } : {});

const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.goto(server.url);
    await page.waitForFunction(() => window.movePage, undefined, { timeout: 60_000 });
    const drawn = [];
    for (const row of args.rows)
        drawn.push({ row, ...(await page.evaluate((one) => window.movePage.drawMove(one), row)) });
    await page.setContent(createSheet(drawn));
    mkdirSync(dirname(resolve(args.out)), { recursive: true });
    await page.screenshot({ path: args.out, fullPage: true });
} catch (error) {
    errors.push(error instanceof Error ? error.message : `${error}`);
} finally {
    await browser.close();
    server.close();
    old?.remove();
}
if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
}
console.log(args.out);

/** The sheet: for each combination its name, and its strips from each side. */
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
