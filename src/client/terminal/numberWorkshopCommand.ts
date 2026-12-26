import { WORKSHOP_PAGES } from '../workshopPages.ts';
import { openPage } from './openPage.ts';
import { definePageCommand } from './pageCommand.ts';

export const numberWorkshopCommand = definePageCommand({
    name: 'numberworkshop',
    help: 'Opens the number workshop in a new tab, with what players deal, wear and survive next to what they should',
    details: ['It shows what `npm run numbers` measured last, and changes nothing.'],
    examples: ['numberworkshop'],
    run() {
        openPage(WORKSHOP_PAGES.numbers.address);
        return 'Opened the number workshop in a new tab';
    },
});
