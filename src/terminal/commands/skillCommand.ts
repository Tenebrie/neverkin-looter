import { defineWorldCommand } from '../defineCommand.ts';

export const skillCommand = defineWorldCommand({
    name: 'skill',
    help: 'Makes all your skills ready again',
    run({ player }) {
        player.cooldowns = {};
        return 'Your skills are ready';
    },
});
