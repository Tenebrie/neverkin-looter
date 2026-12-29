import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readCode, rememberCode } from './codeOnDisk.ts';

let folder: string;
const write = (name: string, text: string) => writeFileSync(join(folder, name), text);

beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'code-'));
    write('start.mjs', "import { a } from './a.ts';\nimport 'node:fs';\nconsole.log(a);\n");
    write('a.ts', "import type { T } from './types.ts';\nexport { b as a } from './b.ts';\n");
    write('b.ts', "import { a } from './a.ts';\nexport const b = () => a;\n");
    write('types.ts', 'export type T = 1;\n');
    write('other.ts', 'export const other = 1;\n');
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

it('notices a change in anything that the script runs, however far away', () => {
    const hasChanged = rememberCode(join(folder, 'start.mjs'));
    expect(hasChanged()).toBe(false);
    write('b.ts', 'export const b = 2;\n');
    expect(hasChanged()).toBe(true);
});

it('ignores comments, types and files that it never runs', () => {
    const hasChanged = rememberCode(join(folder, 'start.mjs'));
    write('b.ts', "// Why.\nimport { a } from './a.ts';\nexport const b = (): unknown => a;\n");
    write('types.ts', 'export type T = 2;\n');
    write('other.ts', 'export const other = 2;\n');
    expect(hasChanged()).toBe(false);
});

it('counts a file that is gone as a change', () => {
    const hasChanged = rememberCode(join(folder, 'start.mjs'));
    rmSync(join(folder, 'b.ts'));
    expect(hasChanged()).toBe(true);
});

it('has nothing of the game itself in what plays it, or every change of that would ask for a restart', () => {
    const repo = resolve(import.meta.dirname, '..');
    const files = [...readCode(join(repo, 'scripts/play.mjs')).keys()];
    const ofGame = files
        .map((file) => relative(repo, file))
        .filter((file) => file.startsWith('src/'));
    expect(ofGame).toEqual(['src/soundLibrary/soundPile.ts']);
    expect(files.some((file) => file.endsWith('soundRecipes.ts'))).toBe(false);
});
