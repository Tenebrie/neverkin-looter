import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

/** Quick and light, where the Flare Pistol is slow and heavy. */
export const nailGun = defineItem({
    name: 'Nail Gun',
    flavor: 'Holds shelves up and visitors off.',
    image: {
        alt: 'A battered old nail gun seen from the side, the short blunt muzzle pointing right and the grip pointing down. A rounded grey-blue metal body with worn edges, a slanted magazine full of long steel nails running from the muzzle down to the bottom of the grip, a simple trigger, and a grip wrapped in faded teal tape.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    wornOn: 'weapon',
    shape: ['##', '##'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon:
        'M4 6 L36 6 L36 11 L44 11 L44 18 L36 18 L36 22 L20 22 L20 42 L8 42 L8 22 L4 22 Z ' +
        'M36 24 L42 24 L26 46 L22 43 Z',
    wornModel: { name: 'handgun', color: 0x7f97a8, trim: 0x2f6f73 },
    weapon: {
        ...{ kind: 'handgun', fights: 'ranged', power: 'attack' },
        damage: { min: 6, max: 8 },
        speed: 1.25,
    },
    weakType: 'kinetic',
});
