import { defineItem } from '../defineItem.ts';

export const weldingGloves = defineItem({
    name: 'Welding Gloves',
    flavor: 'Thick leather to the elbow. What doesn’t burn through them, they shrug off quickly.',
    image: {
        alt: 'A pair of thick welder’s gloves of tan split leather that reach to the elbow, side by side, scorched black at the fingertips and spotted with small burn marks.',
        style: 'facetedFantasy',
        seed: 30,
        size: 512,
    },
    wornOn: 'hands',
    shape: ['##', '##'],
    drop: 1,
    wornModel: { name: 'longGloves', color: 0x9a7248, trim: 0x2a2320 },
    icon:
        'M3 22 L3 10 L5 5 L8 10 L9 4 L12 10 L14 5 L16 11 L20 8 L21 11 L17 18 L17 22 Z ' +
        'M45 22 L45 10 L43 5 L40 10 L39 4 L36 10 L34 5 L32 11 L28 8 L27 11 L31 18 L31 22 Z ' +
        'M3 15 L17 15 L17 17 L3 17 Z M31 15 L45 15 L45 17 L31 17 Z',
    stats: { armor: 2, fireResistance: 50, naturalResistanceRecovery: 0.5 },
});
