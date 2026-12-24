import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

export const flarePistol = defineItem({
    name: 'Flare Pistol',
    flavor: 'Made for distress signals, and it still sends one. Half the shot is the shot, half is the fire.',
    image: {
        alt: 'An old orange emergency flare gun from a lifeboat kit, seen from the side, the barrel pointing right and the grip pointing down. Chunky moulded plastic, with one fat, smooth round tube for a barrel and the brass rim of a flare cartridge showing at its back end, behind a simple hammer. Scuffed and faded, the cracked grip wrapped in black tape, and a wisp of red smoke curling from the wide mouth of the barrel.',
        style: 'facetedFantasy',
        seed: 36,
        size: 512,
    },
    wornOn: 'weapon',
    shape: ['##', '##'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon:
        'M4 7 L40 7 L40 17 L4 17 Z M38 4 L46 4 L46 20 L38 20 Z ' +
        'M6 17 L18 17 L21 44 L8 44 Z M18 17 Q28 24 22 31 L20 28 Q23 24 18 21 Z',
    wornModel: { name: 'handgun', color: 0xe0703a, trim: 0x2a2622 },
    weapon: {
        ...{ kind: 'handgun', fights: 'ranged', power: 'attack' },
        damage: { min: 8, max: 12 },
        speed: 0.85,
    },
    types: { fire: 0.5 },
    weakType: 'kinetic',
});
