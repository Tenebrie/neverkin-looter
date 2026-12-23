import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it.each(['0', 'many', '1.5'])('refuses to compare %s fights', (fights) => {
    const script = join(import.meta.dirname, 'compareFights.ts');
    const { status, stdout, stderr } = spawnSync(
        process.execPath,
        [script, 'HEAD', '--fights', fights],
        { encoding: 'utf8' },
    );
    expect(stdout).toBe('');
    expect(stderr).toContain('--fights takes a whole number');
    expect(status).toBe(1);
});
