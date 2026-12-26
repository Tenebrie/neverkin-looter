import type { BuffDef } from '../../sim/api.ts';
import { defineItem } from '../defineItem.ts';

const ICON =
    'M8 10 Q14 4 20 10 Q36 20 54 8 Q62 4 66 12 Q62 22 54 24 L52 24 L50 38 L38 38 L36 25 Q22 26 12 20 Z ' +
    'M42 38 L46 38 L46 41 L51 41 L51 47 L37 47 L37 41 L42 41 Z';

export const riding: BuffDef = {
    name: 'Riding',
    icon: 'M2 8 Q5 5 7 8 Q12 11 18 7 Q21 5 22 8 Q21 12 18 12.5 L17 18 L13 18 L12 13 Q7 13 3 11 Z M14 18 L16 18 L16 19 L18 19 L18 22 L12 22 L12 19 L14 19 Z',
    description:
        'You go wherever your mount goes, and gain what their saddle gives. Click them again to hop off.',
    theme: { hot: 0xffe6c0, main: 0xc98a4a, deep: 0x4a2a14 },
};

/** The user's own unique: a proper saddle, for one ally to ride on a deer's back. */
export const highHorse = defineItem({
    name: 'High Horse',
    wornOn: 'back',
    shape: ['###', '###'],
    // As a unique, among uniques.
    drop: 1,
    icon: ICON,
    image: {
        alt: 'A comfortable leather riding saddle: a deep padded seat of soft honey-brown leather with neat pale stitching and a high rounded back, a long rounded flap of darker chestnut leather on its side, and a polished brass stirrup hanging from a leather strap over the flap. A folded dark green wool blanket lies under it. Well made and well cared for.',
        style: 'facetedFantasy',
        // Drawn on the user's PC, where a seed gives another picture than here.
        seed: 6,
        size: 512,
    },
    wornModel: { name: 'ridingSaddle', color: 0x6a3820, trim: 0x2f5a44 },
    stats: { armor: 2 },
    inherent: ['heavySaddle', 'ofTheHighSeat', 'ofTheCharge'],
    seat: { fits: ['human'], gives: 'riding' },
    effect: 'One of your humanoid allies may [[Ride]] on your back.',
    flavor: 'Strictly speaking, a deer.',
    hint: 'For someone with four legs and one good friend.',
});
