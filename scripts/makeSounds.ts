// Makes sounds from descriptions with a model on this Mac, and puts them on the pile of the sound workshop, where the user
// keeps or rejects them: `npm run sounds:make -- <file>`
//
// The file is a list of what to make, such as
//   [{ "cue": "coldCast", "name": "breath", "prompt": "A short gust of icy wind, dry", "seconds": 1.5, "seeds": [1, 2] }]
// which makes coldCast-breath1 and coldCast-breath2. Each takes about 20 seconds. The same seed makes the same sound again, so
// what is there already is left alone. `steps` is how carefully it works, 30 unless told.
import { spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    renameSync,
    writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { CUES } from '../src/client/sound/cues.ts';
import { findCue } from '../src/soundLibrary/soundDraft.ts';
import type { SoundOrder } from './madeSounds.ts';
import type { Standing } from './soundStandings.ts';
import { MADE_SOUNDS, readAllSounds, readMadeSounds, toMadeSounds } from './madeSounds.ts';
import { getMainCheckout } from './mainCheckout.ts';

interface Wish {
    cue: string;
    name: string;
    prompt: string;
    seconds: number;
    seeds: readonly number[];
    steps?: number;
}

const PYTHON = join(homedir(), '.cache/entailorment-ears/moss/venv/bin/python');
const USUAL_STEPS = 30;

const [path] = process.argv.slice(2);
if (path === undefined) throw new Error('Say which file has the list of what to make');
const wishes = JSON.parse(readFileSync(path, 'utf8')) as Wish[];
const known = readAllSounds();
const wanted = wishes.flatMap(({ cue, name, prompt, seconds, seeds, steps = USUAL_STEPS }) => {
    if (!findCue(CUES, cue)) throw new Error(`There is no cue called ${cue}`);
    return seeds.map((seed): [string, SoundOrder & Standing] => [
        `${cue}-${name}${seed}`,
        { prompt, seconds, seed, steps, pile: { cue, why: prompt } },
    ]);
});
const missing = wanted.filter(([name]) => !Object.hasOwn(known, name));
toMadeSounds(Object.fromEntries(missing));

const folder = mkdtempSync(join(tmpdir(), 'madeSounds-'));
const getDraft = (name: string) => join(folder, `${name}.wav`);
const orders = missing.map(([name, { prompt, seconds, seed, steps }]) => ({
    ...{ file: getDraft(name), prompt, seconds, seed, steps },
}));
if (orders.length > 0)
    spawnSync(PYTHON, [join(import.meta.dirname, 'soundMaker.py')], {
        input: JSON.stringify(orders),
        stdio: ['pipe', 'inherit', 'inherit'],
    });

const pile = join(getMainCheckout(), 'sounds/pile');
mkdirSync(pile, { recursive: true });
const made = missing.filter(([name]) => existsSync(getDraft(name)));
for (const [name] of made) renameSync(getDraft(name), join(pile, `${name}.wav`));
const all = Object.entries({ ...readMadeSounds(), ...Object.fromEntries(made) });
const sorted = Object.fromEntries(all.sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(MADE_SOUNDS, `${JSON.stringify(sorted, null, 4)}\n`);
console.log(
    `Made ${made.length} of ${wanted.length} sounds. ${wanted.length - missing.length} were there`,
);
if (made.length < missing.length) process.exitCode = 1;
