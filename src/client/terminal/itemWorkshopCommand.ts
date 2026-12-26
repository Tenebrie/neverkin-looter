import { WORKSHOP_PAGES } from '../workshopPages.ts';
import { openPage } from './openPage.ts';
import { definePageCommand } from './pageCommand.ts';

export const itemWorkshopCommand = definePageCommand({
    name: 'itemworkshop',
    help: 'Opens the item workshop in a new tab, to browse, check and edit items and affixes',
    details: [
        'Edits there are a draft in this browser. Sending it writes a report, and never changes the game.',
    ],
    examples: ['itemworkshop'],
    run() {
        openPage(WORKSHOP_PAGES.items.address);
        return 'Opened the item workshop in a new tab';
    },
});
