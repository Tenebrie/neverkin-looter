import { describe, expect, it } from 'vitest';
import { number, oneOf, isSet } from './argumentTypes.ts';
import { quoteWord, splitLine } from './commandLine.ts';
import { complete, takeSuggestion } from './completion.ts';
import { createDefiner, many, optional } from './defineCommand.ts';
import type { Command, Vocabulary } from './defineCommand.ts';
import { findMatches, findMeant } from './matching.ts';
import { describeUsage, runLine } from './runCommand.ts';

const known: Vocabulary = {
    content: { room: { width: 10, height: 10 }, actors: {}, skills: {} },
};
const animals = [
    { value: 'swarmRat', note: 'Bloom Rat' },
    { value: 'quillRat', note: 'Quill Rat' },
    { value: 'runt', note: 'Bloom Runt' },
    { value: 'brute', note: 'Brute' },
];
const animal = oneOf('animal', () => animals);
const color = oneOf('color', () => [{ value: 'red' }, { value: 'sky blue' }]);

const define = createDefiner<unknown[]>();
const paint = define({
    name: 'paint',
    help: 'Paints an animal',
    args: { animal, color: optional(color) },
    flags: { coats: number({ least: 1, most: 3, isWhole: true }), spots: many(color), dry: isSet },
    run(heard, values) {
        heard.push(values);
        return `Painted ${values.animal}`;
    },
});
const secret = define({
    name: 'secret',
    help: 'Only where it can be used',
    isAvailable: ({ builds }) => builds !== undefined,
    run: () => ['one', 'two'],
});
const commands: readonly Command<unknown[]>[] = [paint, secret];

const run = (line: string) => {
    const heard: unknown[] = [];
    return { said: runLine(line, commands, heard, known), heard };
};
const suggest = (line: string, cursor = line.length) =>
    complete(line, cursor, commands, known).suggestions.map(({ value }) => value);

describe('a line', () => {
    const wordsOf = (line: string) => splitLine(line).words.map(({ text }) => text);

    it('splits at spaces, but not in quotes or after a backslash', () => {
        expect(wordsOf(`give  "old hat" 'a "b"' c\\ d ""`)).toEqual([
            ...['give', 'old hat', 'a "b"', 'c d', ''],
        ]);
        expect(splitLine('say "hello').openQuote).toBe('"');
    });

    it('ends at a comment, which a colour is not', () => {
        expect(wordsOf('tune sun #ffc080 # was #ffffff')).toEqual(['tune', 'sun', '#ffc080']);
    });

    it('gives back a word that is quoted when it needs to be', () => {
        for (const word of ['plain', 'sky blue', 'a"b', 'back\\slash', ''])
            expect(wordsOf(quoteWord(word))).toEqual([word]);
    });
});

describe('matching', () => {
    const match = (typed: string) => findMatches(typed, animals).map(({ value }) => value);

    it('forgives, with the most likely first', () => {
        expect(match('rat')).toEqual(['swarmRat', 'quillRat']);
        expect(match('ru')).toEqual(['runt', 'brute']);
        expect(match('bloom')).toEqual(['swarmRat', 'runt']);
        expect(match('smrt')).toEqual(['swarmRat']);
        expect(match('xyz')).toEqual([]);
    });

    it('takes part of a name only if it is clear which is meant', () => {
        expect(findMeant('SWARM', animals, 'animal').value).toBe('swarmRat');
        expect(() => findMeant('rat', animals, 'animal')).toThrow(
            '"rat" could be swarmRat, quillRat',
        );
        expect(() => findMeant('cat', animals, 'animal')).toThrow(/No animal .* swarmRat/);
        // Letters in between are left out only in suggestions.
        expect(() => findMeant('smrt', animals, 'animal')).toThrow('Did you mean: swarmRat');
    });
});

describe('running a line', () => {
    it('reads arguments and flags in any order', () => {
        const { said, heard } = run(
            'paint --coats 2 quill "sky blue" --spots red --spots=sky --dry',
        );
        expect(said).toEqual(['Painted quillRat']);
        expect(heard).toEqual([
            {
                ...{ animal: 'quillRat', color: 'sky blue' },
                ...{ coats: 2, spots: ['red', 'sky blue'], dry: true },
            },
        ]);
        expect(run('paint runt').heard).toEqual([{ animal: 'runt', spots: [] }]);
        expect(run('  # nothing').said).toEqual([]);
    });

    it('says what was wrong, and what is possible', () => {
        const usage = 'paint <animal> [color] [--coats <coats>] [--spots <color>]... [--dry]';
        expect(describeUsage(paint)).toBe(usage);
        for (const [line, message] of [
            ['pant runt', 'There is no command "pant"'],
            ['pain runt', 'Did you mean paint?'],
            ['secret', 'There is no command "secret"'],
            ['paint', `The animal is missing. Usage: ${usage}`],
            ['paint runt red more', '"more" is one too many'],
            ['paint runt --coats 7', '"7" is not a whole number from 1 to 3'],
            ['paint runt --coats 1.5', '"1.5" is not a whole number'],
            ['paint runt --coats', '--coats needs a coats'],
            ['paint runt --size 3', 'There is no flag --size. Possible: --coats, --spots, --dry'],
            ['paint runt --dry=no', '--dry takes no value'],
            ['paint "runt', 'A quote is never closed: "'],
        ] as const)
            expect(() => run(line), line).toThrow(message);
    });
});

describe('completing', () => {
    it('offers commands, then what each argument can be, then flags', () => {
        expect(suggest('paint ')).toEqual(animals.map(({ value }) => value));
        expect(suggest('paint rat')).toEqual(['swarmRat', 'quillRat']);
        expect(suggest('paint runt ')).toEqual([
            ...['red', 'sky blue', '--coats', '--spots', '--dry'],
        ]);
        expect(suggest('paint runt red ')).toEqual(['--coats', '--spots', '--dry']);
        expect(suggest('paint --coats 2 --spots red runt --')).toEqual(['--spots', '--dry']);
        expect(suggest('paint runt --spots ')).toEqual(['red', 'sky blue']);
        expect(suggest('unknown ')).toEqual([]);
    });

    it('goes on after a command as soon as it can be no other', () => {
        const names = animals.map(({ value }) => value);
        for (const line of ['p', 'pai']) expect(suggest(line)).toEqual(['paint', ...names]);
        expect(suggest('paint')).toEqual(names);
        // Of two that start alike, it is the one that is typed out.
        const pairs = [paint, define({ name: 'paints', help: 'More', run: () => [] })];
        const of = (line: string) => complete(line, line.length, pairs, known);
        expect(of('pai').suggestions.map(({ value }) => value)).toEqual(['paint', 'paints']);
        expect(of('paint').suggestions).toHaveLength(names.length);
        const rat = of('paint').suggestions[1];
        if (!rat) throw new Error('Nothing to take');
        expect(takeSuggestion('paint', of('paint'), rat).line).toBe('paint quillRat ');
        expect(takeSuggestion('pai', complete('pai', 3, commands, known), rat).line).toBe(
            'paint quillRat ',
        );
    });

    it('says what is expected where there is nothing to offer', () => {
        const { suggestions, expected, usage } = complete(
            'paint runt --coats ',
            19,
            commands,
            known,
        );
        expect(suggestions).toEqual([]);
        expect(expected).toBe('a whole number from 1 to 3');
        expect(usage).toMatch(/^paint/);
    });

    it('replaces the word at the cursor, and leaves the rest', () => {
        const line = 'paint rat red';
        const completion = complete(line, 8, commands, known);
        const [first] = completion.suggestions;
        if (!first) throw new Error('Nothing to take');
        expect(takeSuggestion(line, completion, first)).toEqual({
            line: 'paint swarmRat red',
            cursor: 15,
        });
        const end = complete('paint runt sky', 14, commands, known);
        expect(takeSuggestion('paint runt sky', end, { value: 'sky blue' }).line).toBe(
            'paint runt "sky blue" ',
        );
    });
});
