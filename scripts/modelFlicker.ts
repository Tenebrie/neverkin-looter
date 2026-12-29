// Lists where our own models flicker because two of their surfaces lie in the same plane, see
// surfaceFights.ts. Positions are in metres in the piece's own space, x to the right, y up and z to the
// front, as the kits' scripts have them.
//   node scripts/modelFlicker.ts [glb files]
// Without files, every piece of every kit, and then the town, where models may also flicker against each other. Those are
// where they are in the world, as `placedFights.test.ts` wants none of them.
import { readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { content } from '../src/content/gameContent.ts';
import { readPaintedMesh } from './glbMesh.ts';
import { findPlacedFights } from './placedFights.ts';
import type { SurfaceFight } from './surfaceFights.ts';
import { findSurfaceFights } from './surfaceFights.ts';

const KITS = 'public/models';
/** How many places to list of each model. */
const SHOWN = 8;

const given = process.argv.slice(2);
const files =
    given.length > 0
        ? given
        : readdirSync(KITS, { recursive: true, encoding: 'utf8' })
              .filter((file) => file.endsWith('.glb'))
              .sort()
              .map((file) => join(KITS, file));
const describe = ({ at, area }: SurfaceFight) =>
    `${Math.ceil(area * 1e4)} cm² at ${at.map((value) => value.toFixed(2)).join(', ')}`;
let found = 0;
for (const file of files) {
    const fights = findSurfaceFights(readPaintedMesh(file));
    found += fights.length;
    if (fights.length === 0) continue;
    console.log(`${basename(file, '.glb')}: ${fights.length}`);
    for (const fight of fights.slice(0, SHOWN)) console.log(`  ${describe(fight)}`);
}
console.log(`${found} places in ${files.length} models`);
if (given.length === 0) {
    const between = findPlacedFights(content);
    for (const fight of between) console.log(`${fight.kinds.join(' and ')}: ${describe(fight)}`);
    console.log(`${between.length} places between models in town`);
}
