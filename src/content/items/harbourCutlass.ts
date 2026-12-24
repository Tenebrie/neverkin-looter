import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

export const harbourCutlass = defineItem({
    name: 'Harbour Cutlass',
    flavor: 'Meant for boarding ships. These days it mostly opens parcels.',
    image: {
        alt: "A ship's cutlass standing upright with the point at the top: a broad steel blade, twice as long as the grip, whose single edge sweeps in one smooth curve to the point, freckled with rust from salt water, and a small, dented brass bowl guard close around a grip wrapped in tarred rope.",
        style: 'facetedFantasy',
        seed: 5,
        size: 512,
    },
    wornOn: 'weapon',
    shape: ['#', '#', '#'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon:
        'M9 50 L8 24 Q8 10 17 2 Q20 14 16 28 L14 50 Z ' +
        'M4 50 L20 50 L20 53 Q23 60 16 66 L14 64 Q18 60 16 54 L4 54 Z M9 54 L14 54 L14 69 L9 69 Z',
    wornModel: { name: 'sword', color: 0xb8bcc4, trim: 0x9c7a42 },
    weapon: {
        ...{ kind: 'sword', fights: 'melee', power: 'attack' },
        damage: { min: 7, max: 10 },
        speed: 1.1,
    },
    weakType: 'physical',
});
