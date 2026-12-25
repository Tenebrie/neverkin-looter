// Makes a page to choose between the pictures that items have now and those of some runs of `npm run images`.
//   node scripts/pictureChoice.mjs logs/images/<run>... [--suggest <kind>-<seed>,...] [--skip <kind>-<seed>,...]
// Items are sorted by slot, each with its picture of today first. A suggested picture is chosen from the
// start, and otherwise today's. Skipped ones are left out, such as broken pictures. When two runs have the
// same item and seed, the later run counts. The page lists what was chosen, to paste to the lead developer, who
// keeps it with `npm run images -- --keep`. Writes logs/images/choice/, which it empties first.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ITEM_PICTURE_FOLDER } from '../src/client/itemPictures.ts';
import { items } from '../src/content/allItems.ts';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { suggest: { type: 'string', default: '' }, skip: { type: 'string', default: '' } },
});
const suggested = new Set(values.suggest.split(',').filter(Boolean));
const skipped = new Set(values.skip.split(',').filter(Boolean));
const OUT = resolve('logs/images/choice');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

/** By item, its new pictures by name. */
const found = new Map();
for (const run of positionals) {
    for (const job of JSON.parse(readFileSync(join(run, 'run.json'), 'utf8')).jobs) {
        const name = `${job.kind}-${job.seed}`;
        const file = join(run, job.cutout);
        if (job.black || skipped.has(name) || !existsSync(file)) continue;
        if (!found.has(job.kind)) found.set(job.kind, new Map());
        found.get(job.kind).set(name, { run: basename(run), file });
    }
}
const missing = [...suggested].filter((name) => !found.get(name.replace(/-\d+$/, ''))?.has(name));
if (missing.length > 0)
    throw new Error(`Suggested, but in none of the runs: ${missing.join(', ')}`);

const getSlot = (kind) => [items[kind].wornOn].flat()[0] ?? 'other';
const kinds = [...found.keys()].sort((a, b) => getSlot(a).localeCompare(getSlot(b)));
const showOption = (kind, value, label, file, chosen) => {
    copyFileSync(file, join(OUT, `${value}.webp`));
    return `<label><input type="radio" name="${kind}" value="${value}" ${chosen ? 'checked' : ''}>
        <img src="${value}.webp" alt=""><span>${label}</span></label>`;
};
let slot;
const rows = kinds.map((kind) => {
    const pictures = [...found.get(kind)];
    const today = join('public', ITEM_PICTURE_FOLDER, `${kind}.webp`);
    const pick = pictures.find(([name]) => suggested.has(name))?.[0];
    const heading = slot === getSlot(kind) ? '' : `<h2>${(slot = getSlot(kind))}</h2>`;
    const old = existsSync(today)
        ? showOption(kind, `${kind}-old`, 'as it is', today, pick === undefined)
        : '';
    const others = pictures.map(([name, { file }]) =>
        showOption(kind, name, name === pick ? 'new, my pick' : 'new', file, name === pick),
    );
    return `${heading}<section><h3>${items[kind].name}</h3><div>${old}${others.join('')}</div></section>`;
});
const runs = Object.fromEntries(
    [...found.values()].flatMap((names) => [...names].map(([name, { run }]) => [name, run])),
);

writeFileSync(
    join(OUT, 'index.html'),
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>Item pictures, old and new</title><style>
body { margin: 0 auto; max-width: 1500px; padding: 24px 24px 160px; background: #12101c; color: #e9e4f2; font: 16px system-ui }
h2 { margin: 48px 0 8px; text-transform: capitalize; color: #e8b48a } h3 { margin: 20px 0 8px; font-weight: 500 }
section div { display: flex; flex-wrap: wrap; gap: 12px }
label { cursor: pointer; text-align: center; color: #a49db5 } input { position: absolute; opacity: 0 }
img { display: block; width: 260px; height: 260px; object-fit: contain; padding: 8px; background: #1b192c; border: 2px solid #2b2840; border-radius: 8px }
:checked + img { border-color: #e8b48a } :checked ~ span { color: #e9e4f2 } :focus-visible + img { outline: 2px solid #fff }
footer { position: fixed; inset: auto 0 0; padding: 12px 24px; background: #1b192c; display: flex; gap: 16px; align-items: center }
textarea { flex: 1; height: 72px; background: #12101c; color: inherit; border: 1px solid #2b2840; font: 13px ui-monospace, monospace }
button { font: inherit; padding: 8px 16px }
</style><h1>Item pictures, old and new</h1><p>Click the one you like best. The choice is remembered on this page. When done, copy the list and paste it to Claude.</p>
<form>${rows.join('')}</form><footer><textarea readonly></textarea><button type="button">Copy</button></footer><script>
const runs = ${JSON.stringify(runs)}, KEY = 'pictureChoice', form = document.querySelector('form'), text = document.querySelector('textarea');
for (const value of Object.values(JSON.parse(localStorage.getItem(KEY) ?? '{}'))) {
    const input = form.querySelector('[value="' + value + '"]'); if (input) input.checked = true;
}
const update = () => {
    const chosen = Object.fromEntries(new FormData(form)), byRun = {};
    for (const value of Object.values(chosen)) (byRun[runs[value] ?? 'as it is'] ??= []).push(value.replace(/-old$/, ''));
    text.value = Object.entries(byRun).map(([run, names]) => run + ': ' + names.join(' ')).join('\\n');
    return chosen;
};
form.addEventListener('change', () => localStorage.setItem(KEY, JSON.stringify(update())));
document.querySelector('button').addEventListener('click', () => { text.select(); document.execCommand('copy'); });
update();
</script></html>`,
);
console.log(join(OUT, 'index.html'));
