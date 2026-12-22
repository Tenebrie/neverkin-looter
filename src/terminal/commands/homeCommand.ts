import { defineWorldCommand } from '../defineCommand.ts';

export const homeCommand = defineWorldCommand({
    name: 'home',
    help: 'Takes you to the town, from where the portal leads back',
    run({ player, simulation: { interventions } }) {
        interventions.sendHome(player);
        return 'You are in the town';
    },
});
