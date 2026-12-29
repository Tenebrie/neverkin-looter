// Paints the shared surfaces that our own kits are made of, such as worn wood, into public/surfaces: a picture of the
// colours of each and one of its relief, which repeat without a seam. The same every time.
//   npm run models:surfaces [-- <names>]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { SurfaceName } from '../src/client/render/three/surfaces.ts';
import { getSurfaceFiles, SURFACE_SIZE, SURFACES } from '../src/client/render/three/surfaces.ts';
import { encodePng } from './pngFile.ts';
import { paintSurface } from './surfacePainting.ts';

const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !SURFACES.includes(name as SurfaceName));
if (unknown.length > 0) {
    console.error(`There is no surface called ${unknown.join(', ')}, only ${SURFACES.join(', ')}`);
    process.exit(2);
}
for (const name of SURFACES) {
    if (wanted.length > 0 && !wanted.includes(name)) continue;
    const pictures = paintSurface(name, SURFACE_SIZE);
    for (const [kind, file] of Object.entries(getSurfaceFiles(name))) {
        const path = resolve('public', file);
        mkdirSync(dirname(path), { recursive: true });
        const png = encodePng(pictures[kind as keyof typeof pictures], SURFACE_SIZE);
        writeFileSync(path, png);
        console.log(`${file}: ${Math.round(png.length / 1024)} KB`);
    }
}
