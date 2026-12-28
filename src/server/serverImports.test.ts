import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
/** What is loaded when the server runs. Types alone aren't. */
const IMPORT =
    /^(?:import|export)\s(?!type\b)(?:[^;]*?\sfrom\s)?'([^']+)';|\bimport\('([^']+)'\)/gm;

/** Everything that a file loads, itself and packages too. */
function listLoaded(file: string, loaded = new Set<string>()): Set<string> {
    if (loaded.has(file)) return loaded;
    loaded.add(file);
    for (const [, name = '', later = ''] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
        const path = name || later;
        if (!path.startsWith('.')) loaded.add(path);
        else if (path.endsWith('.ts')) listLoaded(resolve(dirname(file), path), loaded);
    }
    return loaded;
}

const list = (file: string) =>
    [...listLoaded(resolve(ROOT, file))].map((path) =>
        path.startsWith(ROOT) ? relative(ROOT, path) : path,
    );

it('loads all content, but nothing of the client or three.js', () => {
    const loaded = list('src/server/main.ts');
    expect(loaded).toContain('src/content/skills/chasse/chasse.ts');
    expect(loaded).toContain('ws');
    expect(loaded.filter((path) => /^three|^src\/client\/|(Effect|Shape)\.ts$/.test(path))).toEqual(
        [],
    );
});

it('would notice three.js behind several others', () => {
    expect(list('src/client/render/three/skillEffects.ts')).toContain('three/webgpu');
});
