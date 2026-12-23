import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { findErrors, openProject, planRename } from './renameSymbol.ts';

const FILES = {
    'tsconfig.json': '{ "compilerOptions": { "strict": true, "lib": ["ES2024"], "types": [] } }',
    'skill.ts': `export interface Skill {
    /** Seconds. */
    windup: number;
}
export interface Clock { windup: number }
export const getTime = ({ windup }: Skill) => windup;
`,
    'smash.ts': `import { getTime } from './skill';
import type { Clock, Skill } from './skill';
// The windup is long.
export const smash: Skill = { windup: 1 };
export const clock: Clock = { windup: 2 };
const windup = 3;
export const quick: Skill = { windup };
export const time = getTime(smash) + smash.windup;
`,
    'other.ts': 'export const getTime = () => 0;\n',
    'loose.ts': `import type { Skill } from './skill';
const basics = { windup: 1 };
export const loose: Skill = { ...basics };
`,
};
let folder = '';

beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), 'rename-'));
    for (const [name, text] of Object.entries(FILES)) writeFileSync(join(folder, name), text);
});
afterAll(() => rmSync(folder, { recursive: true }));

const plan = (symbol: string, wanted: string, within?: string) => {
    const { files, mentions, count } = planRename(
        openProject(join(folder, 'tsconfig.json')),
        symbol,
        wanted,
        within,
    );
    const read = (name: string) =>
        [...files].find(([path]) => path.endsWith(`/${name}`))?.[1].split('\n');
    const errors = findErrors(openProject(join(folder, 'tsconfig.json'), files));
    return { read, count, lines: mentions.map(({ line }) => line), errors };
};

it('renames a field wherever it is that field, and nothing else of that name', () => {
    const { read, lines, errors } = plan('Skill.windup', 'windupTime');
    expect(read('skill.ts')).toEqual([
        'export interface Skill {',
        '    /** Seconds. */',
        '    windupTime: number;',
        '}',
        'export interface Clock { windup: number }',
        'export const getTime = ({ windupTime: windup }: Skill) => windup;',
        '',
    ]);
    expect(read('smash.ts')?.slice(2)).toEqual([
        '// The windup is long.',
        'export const smash: Skill = { windupTime: 1 };',
        'export const clock: Clock = { windup: 2 };',
        'const windup = 3;',
        'export const quick: Skill = { windupTime: windup };',
        'export const time = getTime(smash) + smash.windupTime;',
        '',
    ]);
    // The comment.
    expect(lines).toEqual([3]);
    // What it can't know to be one, as it is only made part of one later.
    expect(errors).toEqual([{ path: expect.stringMatching(/loose\.ts$/) as string, line: 3 }]);
});

it('asks which one is meant, and refuses what is not there or no name', () => {
    expect(() => plan('getTime', 'getSeconds')).toThrow(/Several declare getTime/);
    expect(plan('getTime', 'getSeconds', 'skill.ts').read('other.ts')).toBeUndefined();
    expect(() => plan('Skill.nothing', 'something')).toThrow('Nothing declares Skill.nothing');
    expect(() => plan('Skill.windup', 'wind-up')).toThrow("wind-up can't be a name");
});
