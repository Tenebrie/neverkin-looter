import { optional } from '../../terminal/defineCommand.ts';
import { describeUsage, findCommand } from '../../terminal/runCommand.ts';
import { definePageCommand } from './pageCommand.ts';

/** `getNames` lists the commands there are, for completing them. */
export const createHelpCommand = (getCommands: () => readonly { name: string; help: string }[]) =>
    definePageCommand({
        name: 'help',
        help: 'Lists the commands, or explains one',
        examples: ['help spawn'],
        args: {
            command: optional({
                read: (word) => word,
                suggest: () => getCommands().map(({ name, help }) => ({ value: name, note: help })),
            }),
        },
        run({ commands, known }, { command: name }) {
            if (name === undefined) {
                const width = Math.max(...commands.map((one) => one.name.length));
                return [
                    ...commands.map((one) => `${one.name.padEnd(width)}  ${one.help}`),
                    '',
                    'help <command> says more. Part of a name is enough if it is clear.',
                    'Tab completes. ↓ steps into the list, ↑ goes back through earlier lines.',
                ];
            }
            const command = findCommand(name, commands);
            const { args, flags, help, details = [], examples = [] } = command;
            const values = Object.entries({ ...args, ...flags }).flatMap(([arg, def]) => {
                const text = def.describe?.(known);
                return text === undefined ? [] : [`  ${arg}: ${text}`];
            });
            return [
                describeUsage(command),
                help,
                ...values,
                ...details,
                ...examples.map((example) => `  > ${example}`),
            ];
        },
    });
