// Generates images of items with a local image model, to compare styles and later to show in the bag.
//   node scripts/itemImages.mjs [kinds...] [--style klein] [--seeds 4] [--size 768] [--steps n]
// --size is the long side of each image in pixels; the other side follows the item's shape.
// With no kinds, every item that has an image alt. Writes logs/images/<date-time>-<style>/: for
// each item and seed the raw PNG and a cut-out WebP, and sheet.png with every cut-out on the bag's
// colours. The model and LoRA load once, in scripts/itemImageWorker.py, which runs in .venv.
//
// Only one run at a time, and only with the memory its model needs: two models loading at once ran
// the machine out of memory and rebooted it.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { items } from '../src/content/allItems.ts';
import { imageModels, imageStyles, MEMORY_FLOOR, MEMORY_MARGIN } from './imageStyles.ts';
import { nameImageRun, pickImageItems, planImageJobs } from './itemImageJobs.ts';
import { checkMemory, getFreeMemory, isProcessAlive, takeModelLock } from './modelGuards.ts';

const PYTHON = resolve('.venv/bin/python');
const WORKER = resolve('scripts/itemImageWorker.py');
const LOCK = resolve('models/modelRun.lock');

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        style: { type: 'string', default: 'klein' },
        seeds: { type: 'string', default: '4' },
        // Items are shown a few cells large, so more is lost anyway, and a megapixel took twice as long.
        size: { type: 'string', default: '768' },
        steps: { type: 'string' },
    },
});
const style = imageStyles[values.style];
if (!style) {
    console.error(`Unknown style ${values.style}. Styles: ${Object.keys(imageStyles).join(', ')}`);
    process.exit(2);
}
const seeds = Number(values.seeds);
const size = Number(values.size);
const model = imageModels[style.model];
const steps = values.steps === undefined ? model.steps : Number(values.steps);
const isCount = (value) => Number.isInteger(value) && value > 0;
if (!(isCount(seeds) && isCount(steps) && isCount(size))) {
    console.error('--seeds, --steps and --size take whole numbers above 0.');
    process.exit(2);
}
if (!existsSync(PYTHON)) {
    console.error('No .venv: the image model runs in a Python environment in the repo, see .venv.');
    process.exit(2);
}

const kinds = pickImageItems(items, positionals);
if (kinds.length === 0) {
    console.error('No item has an image alt.');
    process.exit(2);
}
const jobs = planImageJobs(items, kinds, style, seeds, size);

let releaseLock;
try {
    releaseLock = takeModelLock(LOCK, process.pid, isProcessAlive);
} catch (error) {
    console.error(error.message);
    process.exit(2);
}
process.on('exit', releaseLock);
// Its need, and the floor that has to stay free while it runs.
const lacking = checkMemory(
    model.memory + MEMORY_FLOOR,
    getFreeMemory(execFileSync('vm_stat', { encoding: 'utf8' })),
);
if (lacking) {
    console.error(lacking);
    process.exit(2);
}

const out = resolve('logs/images', nameImageRun(new Date(), values.style));
mkdirSync(out, { recursive: true });
const run = {
    style: values.style,
    model: style.model,
    weights: model.weights,
    memory: { limit: model.memory + MEMORY_MARGIN, floor: MEMORY_FLOOR },
    lora: style.lora
        ? { path: resolve('models/loras', style.lora.file), scale: style.lora.scale }
        : null,
    steps,
    out,
    jobs,
};
const runFile = join(out, 'run.json');
writeFileSync(runFile, `${JSON.stringify(run, null, 4)}\n`);

const started = performance.now();
console.log(`${jobs.length} images of ${kinds.length} items in ${values.style}, ${steps} steps.`);
const worker = spawn(PYTHON, [WORKER, runFile], { stdio: 'inherit' });
// Stopped from outside: the worker goes too, and the lock is given back on exit.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
        worker.kill(signal);
        process.exit(130);
    });
}
const code = await new Promise((done) => worker.on('exit', done));
const seconds = Math.round((performance.now() - started) / 1000);
if (code !== 0) {
    console.error(`The image worker failed after ${seconds} s.`);
    process.exit(1);
}
console.log(`Done in ${seconds} s, loading included.`);
console.log(relative(process.cwd(), join(out, 'sheet.png')));
