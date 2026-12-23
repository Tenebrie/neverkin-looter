import { execFileSync } from 'node:child_process';

/** The folder of the main checkout, whichever worktree this runs in. What git ignores lives there. */
export function getMainCheckout(from = import.meta.dirname): string {
    const listed = execFileSync('git', ['worktree', 'list', '--porcelain'], {
        cwd: from,
        encoding: 'utf8',
    });
    // Git lists the main one first.
    const main = /^worktree (.*)$/m.exec(listed)?.[1];
    if (main === undefined) throw new Error('This is not a git checkout');
    return main;
}
