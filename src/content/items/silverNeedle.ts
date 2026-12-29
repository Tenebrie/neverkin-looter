import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

export const silverNeedle = defineItem({
    name: 'Silver Needle',
    flavor: 'As long as a forearm, and still threaded. Whatever it was sewing, it was not finished.',
    image: {
        alt: 'A very long sewing needle of bright, polished silver, as long as a forearm, standing upright with its point at the bottom and its eye at the top. It is slightly bent, and tarnished near the eye, and a pale silk thread is tied through the eye and wound closely around the shaft in a neat spiral, ending in a short loose tail.',
        style: 'facetedFantasy',
        seed: 4,
        size: 512,
    },
    wornOn: 'weapon',
    shape: ['#', '#'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon: 'M19 1 C21.5 1.5 22.5 4 21.5 6.5 L20 9 L3.5 45 L2 47 L2.2 44.5 L16 6 C16.8 3 17.5 1 19 1 Z M19 3.5 C18 5 17.8 7 18.4 8 C19.6 7.4 20.4 5 19 3.5 Z M17 9 C8 12 6 20 13 24 C19 28 17 35 9 37 C15 33 15 29 10 26 C3 21 6 11 17 7.5 Z',
    wornModel: { name: 'silverNeedle', color: 0xc9ced6, trim: 0xd9d2c4 },
    weapon: {
        ...{ kind: 'needle', fights: 'mixed', power: 'attack' },
        damage: { min: 3, max: 5 },
        speed: 1.15,
    },
    weakType: 'physical',
    stats: { spellPower: 2 },
});
