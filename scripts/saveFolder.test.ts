import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { getSaveFile } from './saveFolder.ts';

it('is in the main checkout, also for a game that runs in another worktree', () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'saveFolder-')));
    try {
        const main = join(root, 'main');
        mkdirSync(main);
        const git = (...args: string[]) => execFileSync('git', args, { cwd: main });
        git('init', '-q');
        const author = ['-c', 'user.name=Test', '-c', 'user.email=test@localhost'];
        git(...author, 'commit', '-q', '--allow-empty', '-m', 'First');
        git('worktree', 'add', '-q', '--detach', join(root, 'other'));
        expect(getSaveFile('play', main)).toBe(join(main, 'saves/play.json'));
        expect(getSaveFile('dev', join(root, 'other'))).toBe(join(main, 'saves/dev.json'));
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
