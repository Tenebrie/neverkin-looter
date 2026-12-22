import { savedGame } from '../argumentTypes.ts';
import { defineWorldCommand } from '../defineCommand.ts';

export const loadCommand = defineWorldCommand({
    name: 'load',
    help: 'Goes back to a copy of the game, for everyone',
    details: [
        'A copy of what it replaces is kept first, and it says under which name.',
        'Besides those from save, there are older copies that the game made by itself.',
    ],
    examples: ['load beforeTheBoss'],
    args: { name: savedGame },
    run({ savedGames }, { name }) {
        const copy = savedGames.load(name);
        return [`Loaded ${name}`, `To go back: load ${copy}`];
    },
});
