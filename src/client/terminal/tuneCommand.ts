import { isSet } from '../../terminal/argumentTypes.ts';
import { CommandError } from '../../terminal/commandError.ts';
import { optional } from '../../terminal/defineCommand.ts';
import { findMatches, findMeant } from '../../terminal/matching.ts';
import type { TunableInfo, Tuning } from '../tuning.ts';
import { formatValue, readValue, tuning as gameTuning } from '../tuning.ts';
import { definePageCommand } from './pageCommand.ts';

const describeRange = ({ isColor, least, most }: TunableInfo): string =>
    isColor ? 'a colour such as #ffc080' : `a number from ${least} to ${most}`;

const toOptions = (all: readonly TunableInfo[]) =>
    all.map(({ name, help }) => ({ value: name, note: help }));

function describe(one: TunableInfo): string {
    const { name, value, initial, help } = one;
    const change = value === initial ? '' : ` (${formatValue(one, initial)} in the code)`;
    return `${name} ${formatValue(one, value)}${change}: ${help}`;
}

/** What was tuned, as commands that tune it again, with what the code says in a comment. */
export const describeTuned = (tuning: Tuning): string[] =>
    tuning
        .listTuned()
        .map(
            (one) =>
                `tune ${one.name} ${formatValue(one, one.value)} # ${formatValue(one, one.initial)} in the code`,
        );

export const createTuneCommand = (tuning: Tuning) =>
    definePageCommand({
        name: 'tune',
        help: 'Lists, prints or changes values of the picture, such as its light',
        details: [
            'A part of a name prints all that match. What you change stays after a reload.',
            '--diff prints what differs from the code, ready to paste.',
            '--reset puts one back as in the code, or all of them.',
        ],
        examples: ['tune light', 'tune camera.angle 50', 'tune --diff', 'tune --reset'],
        args: {
            name: optional({
                label: 'name',
                read: (word) => word,
                suggest: () => toOptions(tuning.list()),
            }),
            value: optional({
                label: 'value',
                read: (word) => word,
                suggest(_known, [name]) {
                    const one = tuning.list().find((other) => other.name === name);
                    if (!one) return [];
                    const now = { value: formatValue(one, one.value), note: describeRange(one) };
                    const initial = { value: formatValue(one, one.initial), note: 'in the code' };
                    return one.value === one.initial ? [now] : [now, initial];
                },
            }),
        },
        flags: { diff: isSet, reset: isSet },
        run(_context, { name, value: typed, diff = false, reset = false }) {
            const all = tuning.list();
            if (diff) {
                const tuned = describeTuned(tuning);
                return tuned.length > 0 ? tuned : 'Nothing differs from the code';
            }
            if (name === undefined) {
                if (!reset) return all.map(describe);
                tuning.reset();
                return 'Everything is as in the code';
            }
            const matches = findMatches(name, toOptions(all)).filter(({ value }) =>
                value.toLowerCase().includes(name.toLowerCase()),
            );
            const isGroup = matches.length > 1 && !matches.some(({ value }) => value === name);
            if (isGroup && typed === undefined && !reset) {
                const names = matches.map(({ value }) => value);
                return all.filter((one) => names.includes(one.name)).map(describe);
            }
            const meant = findMeant(name, toOptions(all), 'value').value;
            const one = all.find((other) => other.name === meant);
            if (!one) return [];
            if (reset) tuning.set(one.name, one.initial);
            else if (typed !== undefined) {
                const value = readValue(one, typed);
                if (value === undefined)
                    throw new CommandError(`"${typed}" is not ${describeRange(one)}`);
                tuning.set(one.name, value);
            }
            // The list has the same objects, so this is what it is now.
            return describe(one);
        },
    });

export const tuneCommand = createTuneCommand(gameTuning);
