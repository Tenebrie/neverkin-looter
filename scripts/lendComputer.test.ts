import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getKeyCode } from './helperChoice.ts';

const SCRIPT = join(import.meta.dirname, 'lendComputer.sh');
/** Of the right shape, but nobody has the other half. */
const BLOB = `AAAAC3NzaC1lZDI1NTE5AAAAI${'A'.repeat(43)}`;
const KEY = `ssh-ed25519 ${BLOB} Baker`;

/** Starts it with nobody there to answer, so it never gets as far as asking for a password. */
const start = (...words: string[]) => {
    const options = { encoding: 'utf8', input: '' } as const;
    const { status, stdout, stderr } = spawnSync('bash', [SCRIPT, ...words], options);
    return { status, output: stdout + stderr };
};

describe('lendComputer.sh', () => {
    it('has no key of its own', () => {
        expect(readFileSync(SCRIPT, 'utf8')).not.toMatch(
            /AAAAC3NzaC1lZDI1NTE5AAAAI[A-Za-z0-9+/]{43}/,
        );
    });

    it.each([
        ['nothing', ''],
        ['another kind of key', `ssh-rsa ${BLOB}`],
        ['a key that is cut off', KEY.slice(0, 60)],
        ['options before the key', `command="ls" ${KEY}`],
        ['two keys', `${KEY}\n${KEY}`],
        ['a name with signs in it', `${KEY}$(id)`],
    ])('takes no key from %s', (_what, key) => {
        const { status, output } = start(key);
        expect(status).toBe(1);
        expect(output).toBe(
            'That is not one public key of the kind ssh-ed25519. Nothing was changed.\n',
        );
    });

    it('shows whose key it is, with the same code as on the other side, and stops without a yes', () => {
        const { status, output } = start('--try', import.meta.dirname, KEY);
        // On a Mac without Apple's tools it stops earlier.
        if (output.includes('xcode-select')) return;
        expect(status).toBe(1);
        expect(output).toContain('The name on the key: Baker');
        expect(output).toContain(getKeyCode(KEY));
        expect(output).toContain('Nothing was changed.');
    });

    it.each([['--port', '22'], ['--lend', 'much'], ['--from', 'a b'], ['--what']])(
        'stops at an option that makes no sense: %s %s',
        (...words) => {
            expect(start(...words).status).toBe(1);
        },
    );
});
