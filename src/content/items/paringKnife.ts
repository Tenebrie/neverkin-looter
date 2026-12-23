import { defineItem } from '../defineItem.ts';

export const paringKnife = defineItem({
    name: 'Paring Knife',
    flavor: 'Meant for apples.',
    image: {
        alt: 'A small kitchen paring knife standing upright with the point at the top: a short, thin steel blade, worn narrow by years of sharpening, and a dark wooden handle held on with brass rivets.',
        style: 'facetedFantasy',
        seed: 30,
        size: 512,
    },
    wornOn: 'weapon',
    shape: ['#', '#'],
    drop: 1,
    icon: 'M12 2 Q18 10 16 26 L8 26 Q8 12 12 2 Z M5 26 L19 26 L19 29 L5 29 Z M9 29 L15 29 L15 45 Q12 47 9 45 Z',
    wornModel: { name: 'knife', color: 0xc4c8ce, trim: 0x5a4030 },
    weapon: {
        ...{ kind: 'knife', fights: 'melee', power: 'attack' },
        damage: { min: 6, max: 8 },
        speed: 1.25,
    },
    weakType: 'physical',
});
