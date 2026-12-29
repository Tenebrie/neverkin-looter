import { optional } from '../../terminal/defineCommand.ts';
import { findMeant } from '../../terminal/matching.ts';
import type { LookName } from '../pictureLook.ts';
import { chooseLook, getLook, LOOK_NAMES } from '../pictureLook.ts';
import { definePageCommand } from './pageCommand.ts';

const NOTES: Readonly<Record<LookName | 'off', string>> = {
    off: 'As usual',
    pixel: 'Large pixels in few colours',
    fried: 'Burnt, oversharp and far too much',
    ink: 'A printed comic with ink lines and dots',
    paint: 'Oil on canvas',
    print: 'A poster in two inks',
    film: 'A film at night, cold and warm',
};
const OPTIONS = (['off', ...LOOK_NAMES] as const).map((value) => ({ value, note: NOTES[value] }));

export const lookCommand = definePageCommand({
    name: 'look',
    help: 'Gives the whole picture another look, or lists them',
    details: ['Everything but the interface. It stays after a reload'],
    examples: ['look', 'look pixel', 'look off'],
    args: {
        name: optional({ label: 'name', read: (word) => word, suggest: () => OPTIONS }),
    },
    run(_context, { name }) {
        if (name === undefined)
            return OPTIONS.map(({ value, note }) => {
                const isOn = value === (getLook() ?? 'off');
                return `${value}: ${note}${isOn ? ' (now)' : ''}`;
            });
        const meant = findMeant(name, OPTIONS, 'look').value;
        const look = LOOK_NAMES.find((one) => one === meant);
        chooseLook(look);
        return look ? `The look is ${look}: ${NOTES[look]}` : 'The picture looks as usual';
    },
});
