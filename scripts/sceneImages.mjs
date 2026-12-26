// Draws concept art with the local image model: whole pictures of places, monsters and bosses, for
// choosing what the game will look like. Items have a tool of their own, scripts/itemImages.mjs.
//   npm run concepts -- <file> [names...] [--size 1280x720] [--seeds 1] [--first-seed 1] [--steps n]
//                       [--pc]
// The file is JSON, with what all pictures of a place share, and what each one shows:
//   { "pier": { "look": "A funfair on stilts in fog.", "pictures": { "boss": "An organ that..." } } }
// Names pick from it: a whole place such as `pier`, or one picture such as `pier-boss`. The style is
// `sceneStyle` in scripts/imageStyles.ts. The model ignores negations, so describe what is there.
// Seeds count from --first-seed, and the same seed, size and description give the same picture.
//
// Writes logs/concepts/<date-time>-scenes/, with a PNG for each picture and seed, such as
// pier-boss-1.png, and run.json, which has their prompts and the memory around each.
//
// --pc draws on the user's other computer, about four times as fast, see scripts/drawOnPc.mjs. It also
// leaves the memory of this one alone. The same seed gives another picture there.
//
// Only one run at a time on this machine, whether of items or scenes, and it ends early when memory
// runs short, as in scripts/itemImages.mjs. It then names what is left, to be drawn later.
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { drawOnPc } from './drawOnPc.mjs';
import { imageModels, sceneStyle } from './imageStyles.ts';
import { nameImageRun } from './itemImageJobs.ts';
import { drawImages } from './runImageModel.mjs';
import { parseSceneSize, pickScenes, planSceneJobs } from './sceneJobs.ts';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        size: { type: 'string', default: '1280x720' },
        seeds: { type: 'string', default: '1' },
        'first-seed': { type: 'string', default: '1' },
        pc: { type: 'boolean', default: false },
        steps: { type: 'string', default: `${imageModels[sceneStyle.model].steps}` },
    },
});
const [file, ...names] = positionals;
const [seeds, firstSeed, steps] = [values.seeds, values['first-seed'], values.steps].map(Number);
if (!file || ![seeds, firstSeed, steps].every((value) => Number.isInteger(value) && value > 0)) {
    console.error('Usage: npm run concepts -- <file> [names...], see scripts/sceneImages.mjs.');
    console.error('--seeds, --first-seed and --steps take whole numbers above 0.');
    process.exit(2);
}

let plan;
try {
    const prompts = JSON.parse(readFileSync(file, 'utf8'));
    const scenes = pickScenes(prompts, names);
    const size = parseSceneSize(values.size);
    plan = planSceneJobs(prompts, scenes, sceneStyle, size, seeds, firstSeed);
} catch (error) {
    console.error(error.message);
    process.exit(2);
}

console.log(`${plan.jobs.length} pictures of ${values.size}, ${steps} steps.`);
const out = resolve('logs/concepts', nameImageRun(new Date(), 'scenes'));
const run = { styleName: 'scenes', style: sceneStyle, steps, size: values.size, out, ...plan };
const finished = values.pc ? drawOnPc(run) : await drawImages(run);
console.log(relative(process.cwd(), out));
process.exit(finished ? 0 : 1);
