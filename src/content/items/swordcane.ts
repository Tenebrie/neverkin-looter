import { defineHigherBase } from '../defineHigherBase.ts';
import { fencingFoil } from './fencingFoil.ts';

export const swordcane = defineHigherBase(fencingFoil, {
    name: 'Swordcane',
    flavor: 'Every gentleman on the upper decks had one. Few of them ever took it out for a walk.',
    image: {
        alt: "A drawn swordcane standing upright with the point at the top: a narrow, straight, diamond-shaped blade of bright steel, a slim silver collar in place of a guard, and the handle of an elegant black walking cane, ending at the bottom in a silver heron's head.",
    },
    wornModel: { name: 'swordcane', color: 0xdde2ea, trim: 0x1f1c24 },
});
