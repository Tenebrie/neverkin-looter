import { optional } from '../../terminal/defineCommand.ts';
import { findMeant } from '../../terminal/matching.ts';
import type { LookName } from '../pictureLook.ts';
import { chooseLook, getLook, LOOK_NAMES } from '../pictureLook.ts';
import { definePageCommand } from './pageCommand.ts';

const NOTES: Readonly<Record<LookName | 'off', string>> = {
    off: 'As usual',
    film: 'For every day: a film at night, cold and warm',
    velvet: 'For every day: deep, rich and soft',
    moonlit: 'For every day: silver moonlight and golden lamps',
    gouache: 'For every day: paint on rough paper',
    pixel: 'Large pixels in few colours. tune look.pixelRows says how many',
    handheld: 'Four greens on a small screen',
    fried: 'Burnt, oversharp and far too much',
    ink: 'A printed comic with ink lines and dots',
    print: 'A poster in two inks',
    rampage: 'The same poster in ash and blood',
    woodcut: 'Black wood and cream paper',
    blueprint: 'White pencil on blue paper',
    paint: 'Oil on canvas',
    glass: 'A church window',
    stitched: 'Cross-stitch on dark linen',
    noir: 'Black and white, but for what glows',
    deep: 'At the bottom of the sea',
    heat: 'A thermal camera',
};
const OPTIONS = (Object.keys(NOTES) as (keyof typeof NOTES)[]).map((value) => ({
    value,
    note: NOTES[value],
}));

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
