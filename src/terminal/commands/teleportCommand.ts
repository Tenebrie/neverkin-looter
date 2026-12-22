import { number } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';
import { describePlace } from '../describePlace.ts';

export const teleportCommand = defineWorldCommand({
    name: 'tp',
    help: 'Takes you to a position, as pos prints it',
    examples: ['tp 0 -5.5'],
    args: { x: number(), y: number() },
    run({ content, player, simulation: { interventions } }, { x, y }) {
        if (!interventions.send(player, { x, y })) {
            const { width, height } = content.room;
            throw new CommandError(
                `Nobody can be there. The town goes from ${-width / 2} ${-height / 2} to ${width / 2} ${height / 2}, and rifts lie from 1000 1000 on`,
            );
        }
        return `You are at ${describePlace(player.position)}`;
    },
});
