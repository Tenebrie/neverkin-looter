import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

export const emitterBelt = defineItem({
    name: 'Emitter Belt',
    flavor: 'Old shield technology, patched up and worn at the hip. It hums when it fills up again.',
    image: {
        alt: 'A wide belt of worn black webbing laid out straight, with a chunky salvaged metal box at the buckle and a round lens on it that glows faint blue. Patched with tape, with thin wires stitched along the webbing.',
        style: 'facetedFantasy',
        seed: 35,
        size: 512,
    },
    wornOn: 'waist',
    shape: ['###'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    wornModel: { name: 'emitterBelt', color: 0x26262a, trim: 0x6a6e74 },
    icon:
        'M2 9 L70 9 L70 15 L2 15 Z M27 4 L45 4 L45 20 L27 20 Z ' +
        'M31 8 L41 8 L41 16 L31 16 Z M12 9 L14 9 L14 15 L12 15 Z M58 9 L60 9 L60 15 L58 15 Z',
    stats: { barrier: 25 },
});
