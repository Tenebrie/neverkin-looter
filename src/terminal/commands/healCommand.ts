import { defineWorldCommand } from '../defineCommand.ts';

export const healCommand = defineWorldCommand({
    name: 'heal',
    help: 'Restores your health, evasion charges, resistances and barrier, also when you are dead',
    run({ player, simulation: { interventions } }) {
        interventions.restore(player);
        return `You have ${Math.round(player.health)} health`;
    },
});
