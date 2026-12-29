// Builds the sounds of a design from its layers, and puts each where `docs/madeSounds.json` says that it stands, such as on the
// pile of the sound workshop: `npm run sounds:design -- <name>`
//
// A design is `docs/soundDesigns/<name>.sfx.json`, a project of the `sound-effects` skill, whose instructions say how to write one.
// It takes less than a second. The recordings that it uses are free (CC0) and in ~/.sfx-skill. If some are missing, the skill's
// `sfx.py samples --fetch-project` brings them.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { readMadeSounds } from './madeSounds.ts';
import { getMainCheckout } from './mainCheckout.ts';
import type { Standing } from './soundStandings.ts';

const [design] = process.argv.slice(2);
if (design === undefined) throw new Error('Say which design to build');
const main = getMainCheckout();
const project = resolve(import.meta.dirname, `../docs/soundDesigns/${design}.sfx.json`);
const built = join(mkdtempSync(join(tmpdir(), 'soundDesign-')), 'built');
const skill = join(homedir(), '.claude/skills/sound-effects/scripts/sfx.py');
const { status } = spawnSync(
    join(main, '.venv/bin/python'),
    ['-I', skill, 'render', project, '--output', built, '--no-page'],
    { stdio: 'inherit' },
);
if (status !== 0) process.exit(1);

const getFolder = ({ pile, rejected }: Standing) => {
    if (pile) return 'pile';
    return rejected === undefined ? 'raw' : 'rejected';
};
for (const [name, sound] of Object.entries(readMadeSounds())) {
    if (!('design' in sound) || sound.design !== design) continue;
    const folder = join(main, 'sounds', getFolder(sound));
    mkdirSync(folder, { recursive: true });
    copyFileSync(join(built, 'master', `${sound.id}_01.wav`), join(folder, `${name}.wav`));
    console.log(`${name} is in ${getFolder(sound)}`);
}
