import { defineOutfit } from '../defineOutfit.ts';
import { couriersOutfit } from './couriersOutfit.ts';

/** People who drive towards what everyone else drives away from, and sell the weather report. */
export const stormchasersOutfit = defineOutfit({
    name: 'Stormchaser’s',
    look: 'Worn brown leather, khaki and brass.',
    follows: couriersOutfit,
    pieces: {
        stormchasersGoggles: {
            name: 'Goggles',
            wornOn: 'head',
            alt: 'A pair of big round aviator goggles with brass rims and pale blue glass, on a brown leather flying cap with ear flaps.',
            wornModel: { name: 'aviatorGoggles', color: 0x5d3c28, trim: 0xb08d4c },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        stormchasersFlightJacket: {
            name: 'Flight Jacket',
            wornOn: 'torso',
            alt: 'A short brown leather flying jacket with a wide cream sheepskin collar, a slanted zip and a small brass pressure gauge on the chest.',
            wornModel: { name: 'flightJacket', color: 0x5d3c28, trim: 0xcdbfa2 },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        stormchasersInstrumentBelt: {
            name: 'Instrument Belt',
            wornOn: 'waist',
            alt: 'A brown leather belt closed into a ring and seen straight from the front, with a brass buckle, a round brass barometer and a glass tube of rain water hanging from it.',
            wornModel: { name: 'flaskBelt', color: 0x4a3022, trim: 0xb08d4c },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        stormchasersGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'A pair of long brown leather flying gloves with five fingers each and wide cream sheepskin cuffs.',
            wornModel: { name: 'longGloves', color: 0x5d3c28, trim: 0xcdbfa2 },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        stormchasersJodhpurs: {
            name: 'Jodhpurs',
            wornOn: 'legs',
            alt: 'A pair of khaki cloth jodhpurs, both legs full length, very wide and round at the thighs, narrow from the knees to the ankles, with a brown leather patch at each knee.',
            wornModel: { name: 'jodhpurs', color: 0x8a7a5c, trim: 0x5d3c28 },
            picture: { style: 'facetedFantasy', seed: 33, size: 512 },
        },
        stormchasersWeatherSaddle: {
            name: 'Weather Saddle',
            wornOn: 'back',
            alt: 'A brown leather saddle with a cream sheepskin pad and a small brass weather station on it: a pole with a weathervane arrow and a wheel of three round cups.',
            wornModel: { name: 'weatherSaddle', color: 0x5d3c28, trim: 0xb08d4c },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        stormchasersBoots: {
            name: 'Boots',
            wornOn: 'feet',
            alt: 'A pair of tall, plain brown leather boots with round toes and flat soles, laced up the front, with a narrow rim of cream sheepskin at the top.',
            wornModel: { name: 'lacedBoots', color: 0x4a3022, trim: 0xcdbfa2 },
            picture: { style: 'facetedFantasy', seed: 5, size: 512 },
        },
        stormchasersHoofWraps: {
            name: 'Hoof Wraps',
            wornOn: 'hooves',
            alt: 'Two brown leather wraps standing upright side by side, each lined with cream sheepskin and closed with two brass buckles, small enough for a deer’s slender ankles.',
            wornModel: { name: 'hoofWraps', color: 0x5d3c28, trim: 0xcdbfa2 },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
    },
});
