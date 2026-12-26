// Generates images of items with a local image model, to compare styles and later to show in the bag.
//   node scripts/itemImages.mjs [kinds...] [--style facetedFantasy] [--seeds 4] [--first-seed 1]
//                               [--size 768] [--steps n]
//   node scripts/itemImages.mjs --keep logs/images/<run> <kind>-<seed>...
//   node scripts/itemImages.mjs --refinish [kinds...]
// --size is the long side of each image in pixels; the other side follows the item's shape.
// Seeds count from --first-seed. The same seed and description give the same picture, so a redraw
// starts past the seeds used before. With no kinds, every item that has an image alt. Writes
// logs/images/<date-time>-<style>/: for each item and seed the raw PNG and a cut-out WebP, and
// sheet.png with every cut-out on the bag's colours. The model and LoRA load once, in
// scripts/itemImageWorker.py, which runs in .venv.
//
// An image that comes out black is drawn again with the next seed after those planned, at most
// twice an item, and left off the sheet. run.json then lists the images drawn, each with whether it
// came out black and the free memory and swap around it, and the end of the run sums that up.
//
// Each cut-out is trimmed to the object with a little margin, and lifted when it is dark on
// average, so that it reads on the bag's dark cells. The game fits it into its cells as it is.
//
// --keep copies chosen cut-outs of a run into the game, as public/images/items/<kind>.webp, and
// writes nothing else: it says what to add to each item's `image`, which then shows the picture.
//
// --refinish trims and lifts the kept pictures again, of the kinds named or of every item that has
// one, as the worker does now, with no model and nothing drawn again. Each starts from its cut-out
// in logs/images, found by its style, seed and size, or from the kept picture itself when no run
// has it any more. Writes logs/images/<date-time>-refinish/: before/ with the pictures as they
// were, sheet-before.png and sheet.png, which says what was lifted and how much.
//
// Only one run at a time on this machine, from whichever worktree: two models loading at once ran it
// out of memory and rebooted it. A run starts whatever memory is free, and stops if hardly any is left.
// Short of memory between images, it waits a while, and then ends early with what it drew.
import { spawn, spawnSync } from 'node:child_process';
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ITEM_PICTURE_FOLDER } from '../src/client/itemPictures.ts';
import { items } from '../src/content/allItems.ts';
import { getCells, getSize } from '../src/sim/items.ts';
import {
    imageModels,
    imageStyles,
    MEMORY_FLOOR,
    MEMORY_HEADROOM,
    MEMORY_MARGIN,
    MEMORY_WAIT,
} from './imageStyles.ts';
import {
    DEFAULT_IMAGE_SIZE,
    findKeptImage,
    findPictureSources,
    nameImageRun,
    pickImageItems,
    planImageJobs,
    planSpareJobs,
    summarizeImageRun,
} from './itemImageJobs.ts';
import { getMainCheckout } from './mainCheckout.ts';
import { isProcessAlive, takeModelLock } from './modelGuards.ts';

// Other worktrees use the models of the main checkout, rather than download them again.
const MODELS = join(getMainCheckout(), 'models');
const PYTHON = join(getMainCheckout(), '.venv/bin/python');
const env = {
    HF_HOME: join(MODELS, 'huggingface'),
    U2NET_HOME: join(MODELS, 'rembg'),
    ...process.env,
};
const WORKER = resolve('scripts/itemImageWorker.py');
/** In the main checkout, so that runs from every worktree know of each other. */
const LOCK = join(MODELS, 'modelRun.lock');
const RUNS = resolve('logs/images');
/** How the worker says that it ended the run early for memory, with what it drew kept. */
const STOPPED_FOR_MEMORY = 4;

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        style: { type: 'string', default: 'facetedFantasy' },
        seeds: { type: 'string', default: '4' },
        'first-seed': { type: 'string', default: '1' },
        size: { type: 'string', default: `${DEFAULT_IMAGE_SIZE}` },
        steps: { type: 'string' },
        keep: { type: 'string' },
        refinish: { type: 'boolean' },
    },
});

if (values.keep !== undefined) {
    keepImages(values.keep, positionals);
    process.exit(0);
}
if (values.refinish) {
    process.exit(refinishImages(positionals));
}
const style = imageStyles[values.style];
if (!style) {
    console.error(`Unknown style ${values.style}. Styles: ${Object.keys(imageStyles).join(', ')}`);
    process.exit(2);
}
const seeds = Number(values.seeds);
const firstSeed = Number(values['first-seed']);
const size = Number(values.size);
const model = imageModels[style.model];
const steps = values.steps === undefined ? model.steps : Number(values.steps);
const isCount = (value) => Number.isInteger(value) && value > 0;
if (!(isCount(seeds) && isCount(firstSeed) && isCount(steps) && isCount(size))) {
    console.error('--seeds, --first-seed, --steps and --size take whole numbers above 0.');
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
const jobs = planImageJobs(items, kinds, style, seeds, size, firstSeed);
const spares = planSpareJobs(items, kinds, style, seeds, size, firstSeed);

let releaseLock;
try {
    releaseLock = takeModelLock(LOCK, process.pid, isProcessAlive);
} catch (error) {
    console.error(error.message);
    process.exit(2);
}
process.on('exit', releaseLock);

const out = resolve(RUNS, nameImageRun(new Date(), values.style));
mkdirSync(out, { recursive: true });
const run = {
    style: values.style,
    model: style.model,
    weights: model.weights,
    memory: {
        limit: model.memory + MEMORY_MARGIN,
        floor: MEMORY_FLOOR,
        headroom: MEMORY_HEADROOM,
        wait: MEMORY_WAIT,
    },
    size,
    lora: style.lora
        ? { path: join(MODELS, 'loras', style.lora.file), scale: style.lora.scale }
        : null,
    steps,
    out,
    jobs,
    spares,
};
const runFile = join(out, 'run.json');
writeFileSync(runFile, `${JSON.stringify(run, null, 4)}\n`);

const started = performance.now();
console.log(`${jobs.length} images of ${kinds.length} items in ${values.style}, ${steps} steps.`);
const worker = spawn(PYTHON, [WORKER, runFile], { stdio: 'inherit', env });
// Stopped from outside: the worker goes too, and the lock is given back on exit.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
        worker.kill(signal);
        process.exit(130);
    });
}
const code = await new Promise((done) => worker.on('exit', done));
const seconds = Math.round((performance.now() - started) / 1000);
// The worker writes down each image as it is drawn, so this holds also when it stopped.
const summary = summarizeImageRun(JSON.parse(readFileSync(runFile, 'utf8')).jobs);
if (summary) console.log(summary);
if (code === STOPPED_FOR_MEMORY) {
    console.error(`Ended early after ${seconds} s, to keep memory free.`);
    const sheet = join(out, 'sheet.png');
    if (existsSync(sheet)) console.log(relative(process.cwd(), sheet));
    process.exit(1);
}
if (code !== 0) {
    console.error(`The image worker failed after ${seconds} s.`);
    process.exit(1);
}
console.log(`Done in ${seconds} s, loading included.`);
console.log(relative(process.cwd(), join(out, 'sheet.png')));

/** Copies the cut-outs named as `<kind>-<seed>` from a run into the game. */
function keepImages(runFolder, names) {
    if (names.length === 0) {
        console.error('Usage: npm run images -- --keep logs/images/<run> <kind>-<seed>...');
        process.exit(2);
    }
    const run = JSON.parse(readFileSync(join(runFolder, 'run.json'), 'utf8'));
    const folder = resolve('public', ITEM_PICTURE_FOLDER);
    mkdirSync(folder, { recursive: true });
    for (const name of names) {
        let kept;
        try {
            kept = findKeptImage(run, name);
        } catch (error) {
            console.error(error.message);
            process.exit(2);
        }
        if (!items[kept.kind]) {
            console.error(`No item is called ${kept.kind} any more.`);
            process.exit(2);
        }
        const to = join(folder, `${kept.kind}.webp`);
        copyFileSync(join(runFolder, kept.cutout), to);
        const fields = Object.entries(kept.image).map(
            ([key, value]) => `${key}: ${typeof value === 'string' ? `'${value}'` : value}`,
        );
        console.log(
            `${relative(process.cwd(), to)}: add to the image of ${kept.kind}: ${fields.join(', ')}`,
        );
    }
}

/**
 * Trims and lifts the kept pictures of these kinds again, or of every item that has one, from their
 * cut-outs in logs/images where those are left. Returns the exit code.
 */
function refinishImages(kinds) {
    if (!existsSync(PYTHON)) {
        console.error(
            'No .venv: the image worker runs in a Python environment in the repo, see .venv.',
        );
        return 2;
    }
    const folder = resolve('public', ITEM_PICTURE_FOLDER);
    const keptPath = (kind) => join(folder, `${kind}.webp`);
    const kept =
        kinds.length > 0 ? kinds : Object.keys(items).filter((kind) => existsSync(keptPath(kind)));
    const missing = kept.filter((kind) => !items[kind]?.image || !existsSync(keptPath(kind)));
    if (missing.length > 0) {
        console.error(`No kept picture of ${missing.join(', ')}.`);
        return 2;
    }
    const runs = (existsSync(RUNS) ? readdirSync(RUNS) : [])
        .filter((name) => existsSync(join(RUNS, name, 'run.json')))
        .map((name) => ({
            folder: name,
            run: JSON.parse(readFileSync(join(RUNS, name, 'run.json'), 'utf8')),
        }));
    const out = resolve(RUNS, nameImageRun(new Date(), 'refinish'));
    mkdirSync(join(out, 'before'), { recursive: true });
    const jobs = kept.map((kind) => {
        const def = items[kind];
        const before = join(out, 'before', `${kind}.webp`);
        copyFileSync(keptPath(kind), before);
        // The cut-out it was copied from, while it is as kept, and else the newest of its seed.
        const sources = findPictureSources(runs, kind, def.image)
            .map(({ folder: run, cutout }) => join(RUNS, run, cutout))
            .filter((path) => existsSync(path));
        const keptBytes = readFileSync(before);
        const source =
            sources.find((path) => readFileSync(path).equals(keptBytes)) ?? sources[0] ?? before;
        return {
            kind,
            name: def.name,
            seed: def.image.seed,
            cells: getSize(getCells(def.shape)),
            source,
            cutout: `${kind}.webp`,
        };
    });
    const runFile = join(out, 'run.json');
    writeFileSync(runFile, `${JSON.stringify({ style: 'refinish', out, jobs }, null, 4)}\n`);
    const worker = spawnSync(PYTHON, [WORKER, runFile, '--refinish'], { stdio: 'inherit', env });
    if (worker.status !== 0) {
        console.error('The image worker failed, so the kept pictures are as they were.');
        return 1;
    }
    for (const { kind, source } of jobs) {
        copyFileSync(join(out, `${kind}.webp`), keptPath(kind));
        if (source.startsWith(out))
            console.log(`${kind}: from the kept picture, as no run has it.`);
    }
    console.log(`Refinished ${jobs.length} pictures. Before, in ${relative(process.cwd(), out)}:`);
    console.log(relative(process.cwd(), join(out, 'sheet-before.png')));
    console.log(relative(process.cwd(), join(out, 'sheet.png')));
    return 0;
}
