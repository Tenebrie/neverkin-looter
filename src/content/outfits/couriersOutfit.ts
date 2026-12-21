import { defineOutfit } from '../defineOutfit.ts';

/** Fast on the broken roads between city-states. */
export const couriersOutfit = defineOutfit({
    name: 'Courier’s',
    look: 'Patched technical fabric in faded teal and black, bright reflective tape, a little mud.',
    stats: { haste: 0.12, health: 10 },
    pieces: {
        couriersWindbreaker: {
            name: 'Windbreaker',
            wornOn: 'torso',
            alt: 'A thin, many-times-patched windbreaker with a phone mount on the chest strap.',
        },
        couriersGripGloves: {
            name: 'Grip Gloves',
            wornOn: 'hands',
            alt: 'Fingerless cycling gloves with padded palms.',
        },
        couriersLeggings: {
            name: 'Leggings',
            wornOn: 'legs',
            alt: 'Patched running leggings with knee guards and a phone strapped to the thigh.',
        },
        couriersRunners: {
            name: 'Runners',
            wornOn: 'feet',
            alt: 'Worn running shoes, their soles glued back on.',
        },
        couriersHoofWraps: {
            name: 'Hoof Wraps',
            wornOn: 'hooves',
            alt: 'A pair of padded wraps, small and narrow, shaped for a deer’s cloven hooves with two toes each, with reflective tape, for long distances.',
        },
    },
});
