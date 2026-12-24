import { defineHigherBase } from '../defineHigherBase.ts';
import { fencingFoil } from './fencingFoil.ts';

export const swordcane = defineHigherBase(fencingFoil, {
    name: 'Swordcane',
    flavor: 'Every gentleman on the upper decks had one. Few of them ever took it out for a walk.',
    image: {
        alt: "A slender sword with the handle of a walking cane, standing upright with the point at the top: a very long, narrow, straight blade of bright steel that makes up three quarters of its length, a slim silver ring where the blade meets the handle, and a short, smooth handle of polished black wood, ending at the bottom in a small silver heron's head.",
        style: 'facetedFantasy',
        seed: 4,
        size: 512,
    },
    wornModel: { name: 'swordcane', color: 0xdde2ea, trim: 0x1f1c24 },
});
