import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { listModelFiles } from '../src/client/render/three/modelFiles.ts';
import { getSurfaceFiles, SURFACES } from '../src/client/render/three/surfaces.ts';
import { content } from '../src/content/gameContent.ts';
import type { PropDef } from '../src/sim/api.ts';

// The game draws something plain in place of a missing file, so nobody might notice.
it('has a model for every file that the content names', () => {
    const files = listModelFiles(content);
    expect(files).toContain(content.tilesets.drownedHarbour.walls.pieces[0].file);
    const missing = files.filter(
        (file) => !existsSync(join(import.meta.dirname, `../public/models/${file}.glb`)),
    );
    expect(missing).toEqual([]);
});

/** What the parts of a piece are made of, by the names that its kit gives. */
function listMaterials(file: string): string[] {
    const glb = readFileSync(join(import.meta.dirname, `../public/models/${file}.glb`));
    const header = glb.toString('utf8', 20, 20 + glb.readUInt32LE(12));
    const { materials = [] } = JSON.parse(header) as { materials?: { name: string }[] };
    return materials.map(({ name }) => name);
}

it('knows every surface that a kit uses, and has its pictures', () => {
    const used = new Set(listModelFiles(content).flatMap(listMaterials));
    expect([...used].filter((name) => name !== 'painted').toSorted()).toEqual(SURFACES.toSorted());
    for (const name of SURFACES)
        for (const file of Object.values(getSurfaceFiles(name)))
            expect(existsSync(join(import.meta.dirname, '../public', file)), file).toBe(true);
});

// The game draws something plain in place of one that is covered all over, with no more than a warning.
it('has a part without a surface in every piece of a kit', () => {
    const covered = listModelFiles(content).filter((file) => {
        const materials = listMaterials(file);
        return materials.some((name) => SURFACES.some((surface) => surface === name));
    });
    expect(covered.length).toBeGreaterThan(5);
    for (const file of covered) expect(listMaterials(file), file).toContain('painted');
});

// They are built apart from what stands around, and would lose those parts without a word.
it('has no surfaces yet on walls and on what can be knocked over', () => {
    const walls = listModelFiles({ tilesets: content.tilesets });
    const props = Object.entries<PropDef>(content.props).filter(
        ([, def]) => def.topples !== undefined,
    );
    const fragile = listModelFiles({ props: Object.fromEntries(props) });
    expect(fragile.length).toBeGreaterThan(0);
    for (const file of [...walls, ...fragile])
        expect(listMaterials(file), file).not.toContain(expect.toBeOneOf([...SURFACES]));
});
