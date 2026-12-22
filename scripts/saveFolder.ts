import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

/**
 * Where a game is saved: in `saves` of the main checkout, whichever worktree it runs in, so that it
 * survives them. `play` and `dev` have one each.
 */
export function getSaveFile(name: 'play' | 'dev', from = import.meta.dirname): string {
    const listed = execFileSync('git', ['worktree', 'list', '--porcelain'], {
        cwd: from,
        encoding: 'utf8',
    });
    // Git lists the main one first.
    const main = /^worktree (.*)$/m.exec(listed)?.[1];
    if (main === undefined) throw new Error('This is not a git checkout');
    return join(main, 'saves', `${name}.json`);
}
