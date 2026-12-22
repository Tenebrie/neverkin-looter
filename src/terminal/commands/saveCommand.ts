import { defineWorldCommand } from '../defineCommand.ts';
import { isSet } from '../argumentTypes.ts';

export const saveCommand = defineWorldCommand({
    name: 'save',
    help: 'Keeps a copy of the game under a name, to load later',
    details: [
        'It holds every character, what lies in the town, and which rifts are open.',
        'The game saves itself all the time, so this is only for going back.',
    ],
    examples: ['save beforeTheBoss', 'save beforeTheBoss --replace'],
    args: { name: { read: (word: string) => word } },
    flags: { replace: isSet },
    run({ savedGames }, { name, replace = false }) {
        savedGames.save(name, { replace });
        return `Saved as ${name}`;
    },
});
