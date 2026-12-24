import { openPage } from './openPage.ts';
import { definePageCommand } from './pageCommand.ts';

/** Where the sound library is, a page of its own, see `src/soundLibrary`. */
const SOUNDS_ADDRESS = '/sounds';

export const soundsCommand = definePageCommand({
    name: 'sounds',
    help: 'Opens the sound library in a new tab, to hear and adjust the sounds of the game',
    details: [
        'Changes there are a draft in this browser. Sending it writes a report, and never changes the game.',
    ],
    examples: ['sounds'],
    run() {
        openPage(SOUNDS_ADDRESS);
        return 'Opened the sound library in a new tab';
    },
});
