import { WORKSHOP_PAGES } from '../workshopPages.ts';
import { openPage } from './openPage.ts';
import { definePageCommand } from './pageCommand.ts';

export const soundWorkshopCommand = definePageCommand({
    name: 'soundworkshop',
    help: 'Opens the sound workshop in a new tab, to hear and adjust the sounds of the game',
    details: [
        'Changes there are a draft in this browser. Sending it writes a report, and never changes the game.',
    ],
    examples: ['soundworkshop'],
    run() {
        openPage(WORKSHOP_PAGES.sounds.address);
        return 'Opened the sound workshop in a new tab';
    },
});
