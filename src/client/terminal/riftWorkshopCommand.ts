import { openPage } from './openPage.ts';
import { definePageCommand } from './pageCommand.ts';

/** Where the rift workshop is, a page of its own, see `src/riftWorkshop`. */
const RIFTS_ADDRESS = '/rifts';

export const riftWorkshopCommand = definePageCommand({
    name: 'riftworkshop',
    help: 'Opens the rift workshop in a new tab, to draw rooms for rifts and walk in them',
    details: [
        'Changes there are a draft in this browser. Sending it writes a report, and never changes the game.',
    ],
    examples: ['riftworkshop'],
    run() {
        openPage(RIFTS_ADDRESS);
        return 'Opened the rift workshop in a new tab';
    },
});
