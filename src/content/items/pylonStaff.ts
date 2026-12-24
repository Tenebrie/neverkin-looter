import { defineHigherBase } from '../defineHigherBase.ts';
import { lightningStaff } from './lightningStaff.ts';

export const pylonStaff = defineHigherBase(lightningStaff, {
    name: 'Pylon Staff',
    flavor: 'Cut from the last line to the mainland. It still hums when somebody calls.',
    image: {
        alt: 'A tall staff standing upright, made from the arm of an electricity pylon: a slim lattice of galvanised steel struts wrapped with cloth where it is held, a stack of three brown glazed ceramic insulator discs near the top, and a crown of thick bent cable ends with bright blue electric arcs jumping between them.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    wornModel: { name: 'pylonStaff', color: 0x8f989f, trim: 0x7a3f24 },
});
