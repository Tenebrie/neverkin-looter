import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { content } from '../../content/gameContent.ts';
import { worldCommands } from '../../terminal/allWorldCommands.ts';
import { splitLine } from '../../terminal/commandLine.ts';
import { findCommand, readValues } from '../../terminal/runCommand.ts';
import { listChanges, parseChangelog, splitLooks } from './changelog.ts';

const FILE = `# Changelog

Words for whoever reads the file.

## Current

### 2026-02-03

#### Skills

- Kicks kick
  - Try: \`spawn rat\`, then kick it
- Jumps jump

#### Fixes

- Fixed the moon

### 2026-02-01

#### Items

- Hats are \`round\`

## First

### Items

- Added hats
`;

describe('the changelog', () => {
    it('is read as versions, days, groups and changes', () => {
        expect(parseChangelog(FILE)).toEqual([
            {
                name: 'Current',
                parts: [
                    {
                        day: '2026-02-03',
                        groups: [
                            {
                                name: 'Skills',
                                changes: [
                                    { text: 'Kicks kick', tries: '`spawn rat`, then kick it' },
                                    { text: 'Jumps jump' },
                                ],
                            },
                            { name: 'Fixes', changes: [{ text: 'Fixed the moon' }] },
                        ],
                    },
                    {
                        day: '2026-02-01',
                        groups: [{ name: 'Items', changes: [{ text: 'Hats are `round`' }] }],
                    },
                ],
            },
            {
                name: 'First',
                parts: [{ groups: [{ name: 'Items', changes: [{ text: 'Added hats' }] }] }],
            },
        ]);
    });

    it.each([
        ['an unknown group', '#### Skills', '#### Skils', 'line 9: There is no group Skils'],
        ['the same change twice', '- Added hats', '- Jumps jump', 'is there already'],
        ['the same version twice', '## First', '## Current', 'Current is there twice'],
        ['a day that is none', '2026-02-01', '2026-02-31', '2026-02-31 is no day'],
        ['days in the wrong order', '2026-02-01', '2026-02-04', 'the newest day is first'],
        ['groups in the wrong order', '#### Fixes', '#### Skills', 'Skills comes before Skills'],
        ['a group on the wrong level', '#### Fixes', '### Fixes', 'below a day'],
        ['a group with nothing in it', '- Fixed the moon\n', '', 'nothing in Fixes'],
        ['a day with nothing in it', '#### Items\n\n- Hats are `round`\n', '', 'in 2026-02-01'],
        ['a version with nothing in it', '### Items\n\n- Added hats\n', '', 'nothing in First'],
        ['a change outside of any group', '#### Skills\n', '', 'belongs in a group'],
        ['a line that is nothing', '- Jumps jump', 'Jumps jump', 'no heading, no change'],
        ['a second Try:', '- Jumps jump', '  - Try: again', 'one Try:'],
        ['a backtick that stays open', '`round`', '`round', 'never closed'],
        ['other markup', '- Jumps jump', '- *Jumps* jump', 'no other markup'],
        ['a name that stays open', '- Jumps jump', '- **Jumps jump', 'no other markup'],
    ])('refuses %s', (_, before, after, problem) => {
        expect(FILE).toContain(before);
        expect(() => parseChangelog(FILE.replace(before, after))).toThrow(problem);
    });

    it('refuses a file without versions', () => {
        expect(() => parseChangelog('# Changelog\n')).toThrow('no versions');
    });

    it('tells names and code from words', () => {
        expect(splitLooks('**Gym:** `level 8`, then wait')).toEqual([
            { text: 'Gym:', look: 'name' },
            { text: ' ', look: 'plain' },
            { text: 'level 8', look: 'code' },
            { text: ', then wait', look: 'plain' },
        ]);
    });
});

describe('CHANGELOG.md', () => {
    const versions = parseChangelog(
        readFileSync(new URL('../../../CHANGELOG.md', import.meta.url), 'utf8'),
    );
    const [current] = versions;

    it('starts with the version that goes on, told by days', () => {
        expect(current?.name).toBe('Current');
        expect(current?.parts.every(({ day }) => day !== undefined)).toBe(true);
    });

    it('has no full stop after a single sentence, as in the rest of the game', () => {
        const isSingle = (text: string) => !/[.:!?] \S/.test(text);
        const texts = listChanges(versions).flatMap(({ text, tries }) => [text, tries ?? '']);
        expect(texts.filter((text) => isSingle(text) && text.endsWith('.'))).toEqual([]);
    });

    it('only suggests commands that there are', () => {
        const commands = listChanges(current ? [current] : []).flatMap(({ tries = '' }) =>
            splitLooks(tries).flatMap(({ text, look }) => (look === 'code' ? [text] : [])),
        );
        for (const line of commands) {
            const [name = '', ...values] = splitLine(line).words.map(({ text }) => text);
            const command = findCommand(name, worldCommands);
            expect(() => readValues(command, values, { content }), line).not.toThrow();
        }
    });
});
