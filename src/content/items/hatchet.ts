import { defineItem } from '../defineItem.ts';

export const hatchet = defineItem({
    name: 'Hatchet',
    flavor: 'Meant for firewood.',
    image: {
        alt: 'A small old hatchet seen from the side, the handle pointing down and the head at the top with its blade facing right. A worn wooden handle mended with a ring of wire, and a dull grey steel head with a freshly sharpened edge.',
        style: 'facetedFantasy',
        seed: 31,
        size: 512,
    },
    wornOn: 'weapon',
    shape: ['##', '##'],
    drop: 1,
    icon: 'M8 4 L14 4 L14 46 L8 46 Z M14 6 L30 4 Q44 8 46 22 Q36 18 30 20 L14 16 Z',
    wornModel: { name: 'axe', color: 0xa8adb4, trim: 0x7a5a3a },
    weapon: {
        ...{ kind: 'axe', fights: 'melee', power: 'attack' },
        damage: { min: 8, max: 10 },
    },
    weakType: 'physical',
});
