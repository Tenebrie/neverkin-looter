import { definePageCommand } from './pageCommand.ts';

/** `toggle` returns whether they are shown now. */
export const createWaysCommand = (toggle: () => boolean) =>
    definePageCommand({
        name: 'ways',
        help: 'Shows or hides where one can walk in town, and the way to the pointer',
        details: [
            'Green: room to walk. Orange: one only just fits, and no way leads there. Red: taken.',
            'After a click on an item or a person, the white line is the way there.',
        ],
        run: () =>
            toggle() ? 'Ways are shown. Close the terminal to point somewhere' : 'Ways are hidden',
    });
