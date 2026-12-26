import { oneOf } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';

export const analyticsCommand = defineWorldCommand({
    name: 'analytics',
    help: 'Collects how you play from now on, for whoever balances the game',
    details: [
        'It keeps what you press, use, hit, wear and find, what you read about and where your time goes, and nothing of others but what they do to you.',
        'The file stays on the computer that runs the game, in `logs/analytics`, where the oldest go once they take 500 MB.',
        'It goes on in a new world, as after `reset`, and ends with `analytics off`, or when the game restarts.',
    ],
    examples: ['analytics', 'analytics off'],
    args: { wanted: optional(oneOf('on or off', () => [{ value: 'on' }, { value: 'off' }])) },
    run({ record }, { wanted = 'on' }) {
        if (!record) throw new CommandError('No analytics can be kept here');
        const path = record(wanted === 'on');
        return wanted === 'on' ? `Collecting how you play in ${path}` : `Stopped. It is in ${path}`;
    },
});
