import { defineWorldCommand } from '../defineCommand.ts';

export const resetCommand = defineWorldCommand({
    name: 'reset',
    help: 'Starts a new world, with everyone back at the start',
    details: [
        'Items, levels and open rifts are gone, for everyone who ever played here.',
        'A copy is kept first, and it says under which name. The world of a report starts again.',
    ],
    run({ reset }) {
        const copy = reset();
        return [
            'This is a new world',
            copy === undefined
                ? 'Nothing is saved here, so there is no copy of the last one'
                : `To go back: load ${copy}`,
        ];
    },
});
