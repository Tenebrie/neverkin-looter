import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Unpacks the game's `src` as it was in a commit, for comparing it with how it is now, and returns where, and how to
 * throw that away. Its files can be loaded there, and share packages such as Three.js with ours.
 */
export function unpackGame(commit: string): { folder: string; remove: () => void } {
    const folder = mkdtempSync(join(tmpdir(), 'game-'));
    const archive = execFileSync('git', ['archive', commit, 'src'], { cwd: ROOT, maxBuffer: 1e9 });
    execFileSync('tar', ['-x', '-C', folder], { input: archive });
    for (const name of ['node_modules', 'package.json'])
        symlinkSync(join(ROOT, name), join(folder, name));
    return { folder, remove: () => rmSync(folder, { recursive: true, force: true }) };
}
