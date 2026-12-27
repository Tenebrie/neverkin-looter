// Draws a planned run with a local image model, for the tools that plan one: `npm run images` and
// `npm run concepts`. The only way to load an image model: it holds the lock that lets one run at a
// time, from whichever worktree, and gives the worker its limits of memory, see imageStyles.ts.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
    imageModels,
    MEMORY_FLOOR,
    MEMORY_HEADROOM,
    MEMORY_MARGIN,
    MEMORY_WAIT,
} from './imageStyles.ts';
import { summarizeImageRun } from './itemImageJobs.ts';
import { getMainCheckout } from './mainCheckout.ts';
import { holdModelLock } from './modelGuards.ts';

// Other worktrees use the models of the main checkout, rather than download them again.
const MODELS = join(getMainCheckout(), 'models');
export const PYTHON = join(getMainCheckout(), '.venv/bin/python');
export const WORKER = resolve('scripts/itemImageWorker.py');
export const workerEnv = {
    HF_HOME: join(MODELS, 'huggingface'),
    U2NET_HOME: join(MODELS, 'rembg'),
    ...process.env,
};
/** Held by whatever loads a model on this machine. */
const LOCK = 'modelRun.lock';
/** How the worker says that it ended the run early for memory, with what it drew kept. */
const STOPPED_FOR_MEMORY = 4;

/** Ends the process when there is no Python environment to run the worker in. */
export function requirePython() {
    if (existsSync(PYTHON)) return;
    console.error(
        'No .venv: the image worker runs in a Python environment in the repo, see .venv.',
    );
    process.exit(2);
}

/**
 * Draws the jobs into the folder `out`, whose run.json then lists what was drawn, and says how it
 * went. Returns whether everything was drawn, or ends the process when another run has the lock.
 */
export async function drawImages({ styleName, style, steps, size, out, jobs, spares }) {
    requirePython();
    holdModelLock(LOCK);

    const model = imageModels[style.model];
    mkdirSync(out, { recursive: true });
    const run = {
        style: styleName,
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
    const worker = spawn(PYTHON, [WORKER, runFile], { stdio: 'inherit', env: workerEnv });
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
    if (code === 0) console.log(`Done in ${seconds} s, loading included.`);
    else if (code === STOPPED_FOR_MEMORY)
        console.error(`Ended early after ${seconds} s, to keep memory free.`);
    else console.error(`The image worker failed after ${seconds} s.`);
    return code === 0;
}

/**
 * Draws a run elsewhere, with `draw`, and then cuts its pictures out here, also when it ended early. The
 * background remover is a model too, so this machine's lock is held from the start: a run that can't be
 * cut out isn't drawn either. Returns whether everything was drawn and cut out.
 */
export function drawAndCutOut(run, draw) {
    requirePython();
    holdModelLock(LOCK);
    const finished = draw(run);
    const runFile = join(run.out, 'run.json');
    if (!existsSync(runFile)) return false;
    const args = [WORKER, runFile, '--cut-out'];
    const { status } = spawnSync(PYTHON, args, { stdio: 'inherit', env: workerEnv });
    if (status !== 0) console.error('The image worker failed to cut the pictures out.');
    return finished && status === 0;
}
