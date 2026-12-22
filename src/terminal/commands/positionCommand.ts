import { defineWorldCommand } from '../defineCommand.ts';
import { describePlace } from '../describePlace.ts';

export const positionCommand = defineWorldCommand({
    name: 'pos',
    help: 'Prints where you are and where you point, as tp takes them',
    run({ world, player, aim, simulation: { interventions } }) {
        const place = interventions.isInRift(player)
            ? `in the rift of level ${world.rift?.level ?? 1}`
            : 'in the town';
        return [
            `You: ${describePlace(player.position)}, ${place}`,
            `Pointer: ${describePlace(aim)}`,
        ];
    },
});
