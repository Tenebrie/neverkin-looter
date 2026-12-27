import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

/** For whoever keeps the other hand free. */
export const fencingFoil = defineItem({
    name: 'Fencing Foil',
    image: {
        alt: 'A fencing foil standing upright with the point at the top: a very thin, straight steel blade with spots of rust, sharpened to a bare point, a small round bell guard of dented aluminium with flaking red paint, and a straight grip wrapped in worn sports tape.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    wornOn: 'weapon',
    shape: ['#', '#', '#'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon:
        'M11 46 L11.5 12 L12 4 L12.5 12 L13 46 Q17 47 20 50.5 L20 53 L4 53 L4 50.5 Q7 47 11 46 Z ' +
        'M10 53 L14 53 L14 66 L15 66 L15 69 L9 69 L9 66 L10 66 Z',
    wornModel: { name: 'rapier', color: 0xc8ccd2, trim: 0xb0443c },
    weapon: {
        ...{ kind: 'rapier', fights: 'melee', power: 'attack' },
        // More than the others, as it does the work of two alone. With a second one it is worse than two swords.
        damage: { min: 11, max: 13 },
        pairedShare: 0.5,
        speed: 1.2,
    },
    tags: ['singleWielding'],
    weakType: 'physical',
});
