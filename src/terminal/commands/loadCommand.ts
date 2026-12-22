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
        const { copy, aside } = savedGames.load(name);
        return [
            `Loaded ${name}`,
            ...(aside === undefined
                ? []
                : [`The game is saved again. What it couldn't use is kept as ${aside}`]),
            `To go back: load ${copy}`,
        ];
    },
});
