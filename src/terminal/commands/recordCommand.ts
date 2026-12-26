import { oneOf } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';

export const recordCommand = defineWorldCommand({
    name: 'record',
    help: 'Records how you play from now on, for whoever balances the game',
    details: [
        'It keeps what you press, use, hit, wear and find, and nothing of others but what they do to you.',
        'The file stays on the computer that runs the game, in `logs/sessions`.',
        'It ends with `record off`, or when the game restarts.',
    ],
    examples: ['record', 'record off'],
    args: { wanted: optional(oneOf('on or off', () => [{ value: 'on' }, { value: 'off' }])) },
    run({ record }, { wanted = 'on' }) {
        if (!record) throw new CommandError('Nothing can be recorded here');
        const path = record(wanted === 'on');
        return wanted === 'on' ? `Recording how you play in ${path}` : `Recorded in ${path}`;
    },
});
