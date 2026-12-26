import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

export const bossCommand = defineWorldCommand({
    name: 'boss',
    help: 'Takes you to the room of the boss, at its entrance',
    run({ world, player, simulation: { interventions } }) {
        if (!interventions.sendToBoss(player))
            throw new CommandError('No rift is open. Try: rift 1');
        return world.rift?.boss
            ? 'The boss is ahead'
            : 'There is no boss here, but the way home is ahead';
    },
});
