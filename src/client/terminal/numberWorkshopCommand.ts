import { openPage } from './openPage.ts';
import { definePageCommand } from './pageCommand.ts';

/** Where the number workshop is, a page of its own, see `src/numberWorkshop`. */
const NUMBERS_ADDRESS = '/numbers';

export const numberWorkshopCommand = definePageCommand({
    name: 'numberworkshop',
    help: 'Opens the number workshop in a new tab, with what players deal, wear and survive next to what they should',
    details: ['It shows what `npm run numbers` measured last, and changes nothing.'],
    examples: ['numberworkshop'],
    run() {
        openPage(NUMBERS_ADDRESS);
        return 'Opened the number workshop in a new tab';
    },
});
