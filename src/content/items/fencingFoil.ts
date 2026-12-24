import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

/** For whoever keeps the other hand free. */
export const fencingFoil = defineItem({
    name: 'Fencing Foil',
    flavor: 'From the gym of a drowned school. Somebody took the button off the tip.',
    image: {
        alt: 'A fencing foil standing upright with the point at the top: a very thin, straight steel blade with spots of rust, sharpened to a bare point, a small round bell guard of dented aluminium with flaking red paint, and a straight grip wrapped in worn sports tape.',
    },
    wornOn: 'weapon',
    shape: ['#', '#', '#'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon:
        'M11 48 L11.4 10 L12 1 L12.6 10 L13 48 Z M4 50 Q12 42 20 50 L20 53 L4 53 Z ' +
        'M10 54 L14 54 L14 68 L10 68 Z M9 68 L15 68 L15 71 L9 71 Z',
    wornModel: { name: 'rapier', color: 0xc8ccd2, trim: 0xb0443c },
    weapon: {
        ...{ kind: 'rapier', fights: 'melee', power: 'attack', tags: ['singleWielding'] },
        damage: { min: 7, max: 9 },
        speed: 1.2,
    },
    weakType: 'physical',
});
