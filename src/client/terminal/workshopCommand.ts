import { CommandError } from '../../terminal/commandError.ts';
import { definePageCommand } from './pageCommand.ts';

/** Where the item workshop is, a page of its own, see `src/workshop`. */
const WORKSHOP_ADDRESS = '/workshop';

export const workshopCommand = definePageCommand({
    name: 'workshop',
    help: 'Opens the item workshop in a new tab, to browse, check and edit items and affixes',
    details: [
        'Edits there are a draft in this browser. Sending it writes a report, and never changes the game.',
    ],
    examples: ['workshop'],
    run() {
        if (!window.open(WORKSHOP_ADDRESS, '_blank'))
            throw new CommandError(
                `The browser blocked the tab. Open ${WORKSHOP_ADDRESS} yourself.`,
            );
        return 'Opened the item workshop in a new tab';
    },
});
