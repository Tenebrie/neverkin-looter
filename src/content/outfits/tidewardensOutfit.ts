import { defineImplicit, defineOutfit } from '../defineOutfit.ts';
import { bartendersOutfit } from './bartendersOutfit.ts';

/** The flame of a storm lantern. */
const LANTERN = { hot: 0xffe2a6, main: 0xffa94d, deep: 0x5a2c08 };
/** Everyone shines 9 m far by nature, see `ClassBodyDef`, and this is twice as far. */
const LANTERN_LIGHT = { color: 0xffc179, intensity: 55, range: 18 };

/** How far it blinds, in metres, which is as far as its glow is seen. */
const BLINDS = 5;

/** The guards of the Dykewall and the harbours, who walk it at night and are the first to see what comes over it. */
export const tidewardensOutfit = defineOutfit({
    name: 'Tidewarden’s',
    look: 'Dark leather, polished brass and navy blue, faded by salt but kept with care.',
    follows: bartendersOutfit,
    pieces: {
        tidewardensCap: {
            name: 'Cap',
            wornOn: 'head',
            alt: 'A peaked uniform cap of navy-blue wool with a glossy black peak, a cream band and a round brass badge shaped like a wave.',
            wornModel: { name: 'peakedCap', color: 0x24344e, trim: 0xb08d4c },
            picture: { style: 'facetedFantasy', seed: 5, size: 512 },
        },
        tidewardensCoat: {
            name: 'Coat',
            wornOn: 'torso',
            alt: 'A double-breasted navy-blue wool coat with two rows of brass buttons, a high collar, cream piping, small fringed brass epaulettes and big flap pockets.',
            wornModel: { name: 'uniformCoat', color: 0x24344e, trim: 0xb08d4c },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        tidewardensLanternBelt: {
            name: 'Lantern Belt',
            wornOn: 'waist',
            alt: 'Nothing but a wide dark leather belt, closed into a ring and seen straight from the front, with a square brass buckle and a small brass lantern hanging at one side, its glass glowing warm yellow.',
            wornModel: { name: 'lanternBelt', color: 0x3a2a20, trim: 0xb08d4c },
            picture: { style: 'facetedFantasy', seed: 8, size: 512 },
            implicit: defineImplicit({
                pieces: 4,
                ...{ value: BLINDS, isFlat: false },
                describe: (radius) =>
                    `Double your light radius\nLeave enemies within ${radius} m [[Blinded]]`,
                vfx: {
                    light: LANTERN_LIGHT,
                    aura: { color: LANTERN.main, radius: BLINDS },
                    mark: { style: 'lantern', theme: LANTERN },
                },
                react: {
                    pulse(ctx) {
                        for (const enemy of ctx.opponentsNear(ctx.self.position, ctx.value))
                            ctx.give(enemy, 'blinded');
                    },
                },
            }),
        },
        tidewardensGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'A pair of cream leather gloves with five fingers each and wide, stiff navy-blue cuffs, each with one brass button.',
            wornModel: { name: 'longGloves', color: 0xc9bfa6, trim: 0x24344e },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        tidewardensBreeches: {
            name: 'Breeches',
            wornOn: 'legs',
            alt: 'A pair of navy-blue wool trousers, both legs straight and full length, with a cream stripe down each outer side.',
            wornModel: { name: 'stripedTrousers', color: 0x24344e, trim: 0xc9bfa6 },
            picture: { style: 'facetedFantasy', seed: 5, size: 512 },
        },
        tidewardensSignalSaddle: {
            name: 'Signal Saddle',
            wornOn: 'back',
            alt: 'A navy-blue saddle pad with cream piping and a brass-edged leather saddle, with a row of small colourful square signal flags hanging on a line along its side.',
            wornModel: { name: 'signalSaddle', color: 0x24344e, trim: 0xb08d4c },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        tidewardensBoots: {
            name: 'Boots',
            wornOn: 'feet',
            alt: 'A pair of tall black leather boots with brass buckles and thick soles, polished at the toes and stained with salt.',
            wornModel: { name: 'lacedBoots', color: 0x231d1c, trim: 0xb08d4c },
            picture: { style: 'facetedFantasy', seed: 6, size: 512 },
        },
        tidewardensHoofBoots: {
            name: 'Hoof Boots',
            wornOn: 'hooves',
            alt: 'Two short, sturdy black leather boots made for a deer’s cloven hooves, each with a brass rim at the bottom and a brass buckle.',
            wornModel: { name: 'hoofGuards', color: 0x231d1c, trim: 0x75603a },
            picture: { style: 'facetedFantasy', seed: 5, size: 512 },
        },
    },
});
