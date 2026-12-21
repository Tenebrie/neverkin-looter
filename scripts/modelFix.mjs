// Repairs generated 3D models (Meshy's) so that they fit the game's props, with Blender run headless.
//   node scripts/modelFix.mjs <glb files or folders> [--triangles 1500] [--out logs/models/fixed]
// In order: joins a model's meshes and welds its corners; deletes loose pieces and specks, as
// scripts/meshReport.ts finds them, and flat open sheets lying on the ground apart from the rest;
// turns the faces that the report finds inside out; gives each face one colour of a palette of 8
// read from the texture, as the game's props are coloured, with Meshy's magenta filler and faces
// alone in their colour taking their neighbours'; simplifies to about --triangles, keeping the
// silhouette and the borders between clearly different colours; and stands the model with its
// bottom at 0 and its middle above the origin, at its size. Writes a GLB of each to --out, with a
// colour per face corner, one plain one-sided material, and no texture or UVs. Then inspects them
// with `npm run models:sheet -- --inspect`, whose sheets and reports land next to them. The
// terminal ends with, for each model, what was fixed, and the mesh report's verdict before and
// after.
//
// Blender does the meshes, in scripts/modelFixWorker.py, in two steps, each for all the models,
// and scripts/modelFixPlan.ts decides in between. Set BLENDER to the program if `blender` isn't
// it, and KEEP_WORK=1 to keep the files that pass between the steps.
//
// Colours follow Meshy's faces, which don't follow the texture: stripes that run across large
// faces, as on the stalls' awnings, are lost. Splitting faces where colours meet, before or after
// simplifying, was tried: within the triangles, it either distorted the shape, moved the borders,
// or still lost the stripes. Planar dissolve, instead of decimate, would only merge faces that lie
// flat together, which Meshy's bumpy surfaces have few of.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { listMeshProblems, inspectMesh } from './meshReport.ts';
import { parseModelFixArgs } from './modelFixInputs.ts';
import { colorFaces, FACE_SAMPLES, planModelFix } from './modelFixPlan.ts';
import { listModelFiles, nameInspections } from './modelSheetInputs.ts';

const BLENDER = process.env.BLENDER ?? 'blender';
const WORKER = resolve('scripts/modelFixWorker.py');

let args;
let files;
try {
    args = parseModelFixArgs(process.argv.slice(2));
    files = listModelFiles(args.inputs);
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(2);
}
const outputs = nameInspections(files).map((name) => resolve(args.out, `${name}.glb`));
const overwritten = files.find((file) => outputs.includes(resolve(file)));
if (overwritten) {
    console.error(`${overwritten} would be written over: choose another --out`);
    process.exit(2);
}

const work = mkdtempSync(join(tmpdir(), 'models-fix-'));
const jobs = files.map((file, index) => ({
    input: resolve(file),
    blend: join(work, `${index}.blend`),
    prepared: join(work, `${index}-prepared.json`),
    plan: join(work, `${index}-plan.json`),
    result: join(work, `${index}-result.json`),
    output: outputs[index],
}));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const summaries = [];
try {
    runBlender('prepare');
    const plans = jobs.map((job) => {
        const prepared = readJson(job.prepared);
        const plan = planModelFix(prepared);
        const coloring = colorFaces(prepared, plan.palette);
        const { removed, turned, palette } = plan;
        writeFileSync(
            job.plan,
            JSON.stringify({
                removed,
                turned,
                palette,
                colors: coloring.colors,
                triangles: args.triangles,
            }),
        );
        return { delivered: prepared.delivered, plan, coloring };
    });
    mkdirSync(args.out, { recursive: true });
    runBlender('finish');
    for (const [index, job] of jobs.entries())
        summaries.push(summarize(basename(files[index]), plans[index], readJson(job.result)));
} finally {
    if (process.env.KEEP_WORK) console.error(`Kept the work in ${work}`);
    else rmSync(work, { recursive: true, force: true });
}

// The sheets, with the inspection's own report of each model on the way.
const sheets = spawnSync(
    process.execPath,
    ['scripts/modelSheet.mjs', ...outputs, '--inspect', '--out', args.out],
    { stdio: 'inherit' },
);
console.log(`\n${summaries.join('\n\n')}`);
process.exit(sheets.status ?? 1);

/** Runs one step of the worker for every model, quietly unless it fails. */
function runBlender(step) {
    const jobsFile = join(work, `${step}.json`);
    writeFileSync(jobsFile, JSON.stringify({ samples: FACE_SAMPLES, jobs }));
    try {
        execFileSync(
            BLENDER,
            [
                '-b',
                '--factory-startup',
                '--python-exit-code',
                '1',
                '--python',
                WORKER,
                '--',
                step,
                jobsFile,
            ],
            { encoding: 'utf8', stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 },
        );
    } catch (error) {
        console.error(`Blender failed to ${step} the models`);
        console.error(error.stdout ?? '', error.stderr ?? error.message);
        throw error;
    }
}

function toHex(color) {
    const bytes = color.map((value) => Math.round(value * 255));
    return `#${bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

/** What was fixed in a model, its triangles and its verdicts, in a few lines. */
function summarize(name, { delivered, plan, coloring }, result) {
    const before = inspectMesh(delivered).report;
    const after = inspectMesh(result.triangles).report;
    const verdict = (report) => listMeshProblems(report).join('; ') || 'nothing looks wrong';
    const removed =
        plan.removals
            .map(
                ({ kind, pieces, triangles }) =>
                    `${pieces} ${kind}${pieces === 1 ? '' : 's'} (${triangles} triangles)`,
            )
            .join(', ') || 'nothing';
    return [
        `${name}: ${before.triangles} triangles, ${after.triangles} after`,
        `  removed ${removed}; turned ${plan.turned.length} faces outward; simplified ${result.kept} to ${after.triangles}, deleting ${result.flattened} faces of pieces it flattened`,
        `  colours ${plan.palette.map(toHex).join(' ')}; ${coloring.filled} faces of magenta filler and ${coloring.smoothed} alone in their colour took their neighbours'`,
        `  before: ${verdict(before)}`,
        `  after:  ${verdict(after)}`,
    ].join('\n');
}
