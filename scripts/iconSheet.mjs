// Draws icons on skill-bar tiles, and beside each on a buff tile, to see how they read at their real
// sizes.
//   node scripts/iconSheet.mjs                    every skill, buff, damage type and stat with an icon
//   node scripts/iconSheet.mjs hindKick wounded   those, by name
//   node scripts/iconSheet.mjs 'M4 3 L10 3 Z' ... drafts, as SVG paths in a 24 by 24 box
// The picture is written to logs/icons.png.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { buffs } from '../src/content/allBuffs.ts';
import { glossary } from '../src/content/glossary.ts';
import { skills } from '../src/content/allSkills.ts';
import { damageTypes } from '../src/content/damageTypes.ts';

const OUT = 'logs/icons.png';
const TILE = 96;
const GAP = 12;

const wanted = process.argv.slice(2);
const isPath = (arg) => /^[Mm][\s\d.-]/.test(arg);
const everything = { ...glossary, ...damageTypes, ...buffs, ...skills };
const icons =
    wanted.length === 0
        ? Object.entries(everything)
              .filter(([, def]) => def.icon)
              .map(([name, def]) => ({ name, d: def.icon }))
        : wanted.map((arg, i) =>
              isPath(arg)
                  ? { name: `draft ${i + 1}`, d: arg }
                  : { name: arg, d: everything[arg]?.icon },
          );
const missing = icons.filter(({ d }) => !d).map(({ name }) => name);
if (missing.length > 0) throw new Error(`No icon for ${missing.join(', ')}`);

// The buff tile is as large as in the game, see `.buff` in index.html.
const tile = ({ name, d }) => `
    <figure>
        <div class="tiles">
            <div class="tile"><svg viewBox="0 0 24 24"><path d="${d}" fill-rule="evenodd"/></svg></div>
            <div class="buff"><svg viewBox="0 0 24 24"><path d="${d}" fill-rule="evenodd"/></svg></div>
        </div>
        <figcaption>${name}</figcaption>
    </figure>`;
const html = `<style>
    body { margin: 0; padding: ${GAP}px; background: #3a4a28; font: 12px sans-serif; color: #dde; }
    figure { display: inline-block; margin: 0 ${GAP}px ${GAP}px 0; text-align: center; }
    .tiles { display: flex; align-items: end; gap: 6px; }
    .tile { width: ${TILE}px; height: ${TILE}px; border-radius: 14px; background: #17241f;
        border: 2px solid #4b6a52; display: flex; align-items: center; justify-content: center; }
    .tile svg { width: 60%; height: 60%; fill: #fff0d8; }
    .buff { position: relative; width: 30px; height: 30px; border-radius: 6px;
        background: rgb(12 10 26 / 75%); border: 1px solid #c8b890; }
    .buff svg { position: absolute; inset: 4px; fill: #fff0d8; }
</style>${icons.map(tile).join('')}`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({
    viewport: { width: 6 * (TILE + 36 + 3 * GAP), height: 200 },
    deviceScaleFactor: 2,
});
await page.setContent(html);
mkdirSync('logs', { recursive: true });
await page.screenshot({ path: OUT, fullPage: true });
await browser.close();
console.log(OUT);
