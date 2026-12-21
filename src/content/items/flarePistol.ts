import { defineItem } from '../defineItem.ts';

export const flarePistol = defineItem({
    name: 'Flare Pistol',
    flavor: 'Made for distress signals, and it still sends one. Half the shot is the shot, half is the fire.',
    wornOn: 'weapon',
    shape: ['##', '#.'],
    icon:
        'M4 7 L40 7 L40 17 L4 17 Z M38 4 L46 4 L46 20 L38 20 Z ' +
        'M6 17 L18 17 L21 44 L8 44 Z M18 17 Q28 24 22 31 L20 28 Q23 24 18 21 Z',
    damage: { min: 2, max: 6 },
    speed: 0.85,
    types: { kinetic: 0.5, fire: 0.5 },
});
