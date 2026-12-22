import { defineWorldCommand } from '../defineCommand.ts';

export const resetCommand = defineWorldCommand({
    name: 'reset',
    help: 'Starts a new world, with everyone back at the start',
    details: ['Items, levels and open rifts are lost. A world that was loaded is loaded again.'],
    run({ reset }) {
        reset();
        return 'This is a new world';
    },
});
