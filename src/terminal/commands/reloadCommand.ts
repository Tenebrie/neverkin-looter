import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

export const reloadCommand = defineWorldCommand({
    name: 'reload',
    help: 'Gets the latest commit of what is being played, for everyone',
    details: [
        'It builds first, which takes a few seconds, and the game goes on meanwhile.',
        'Characters and what lies in the town are saved, but an open rift is lost.',
        'If there is nothing new, nothing changes.',
    ],
    isAvailable: ({ builds }) => builds !== undefined,
    async run({ builds, say }) {
        if (!builds) throw new CommandError('Only npm run play can reload');
        say('Looking for something new. The game goes on until it is ready.');
        return `Switching to ${await builds.switchTo(undefined, { anyway: false })}`;
    },
});
