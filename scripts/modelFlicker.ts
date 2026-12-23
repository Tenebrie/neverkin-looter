// Lists where our own models flicker because two of their surfaces lie in the same plane, see
// surfaceFights.ts. Positions are in metres in the piece's own space, x to the right, y up and z to the
// front, as the kits' scripts have them.
//   node scripts/modelFlicker.ts [glb files]
// Without files, every piece of every kit.
import { readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { readPaintedMesh } from './glbMesh.ts';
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
let found = 0;
for (const file of files) {
    const fights = findSurfaceFights(readPaintedMesh(file));
    found += fights.length;
    if (fights.length === 0) continue;
    console.log(`${basename(file, '.glb')}: ${fights.length}`);
    for (const { at, area } of fights.slice(0, SHOWN))
        console.log(
            `  ${Math.ceil(area * 1e4)} cm² at ${at.map((value) => value.toFixed(2)).join(', ')}`,
        );
}
console.log(`${found} places in ${files.length} models`);
