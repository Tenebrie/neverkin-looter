import { defineItem } from '../defineItem.ts';

export const pointedHat = defineItem({
    name: 'Pointed Hat',
    flavor: 'The witch’s own. It has seen better days, and it bends at the tip.',
    wornOn: 'head',
    shape: ['#.', '##'],
    icon: 'M2 40 Q24 32 46 40 Q24 47 2 40 Z M9 38 L15 14 Q16 4 23 3 Q18 8 19 15 L31 37 Z',
    wornModel: { name: 'pointedHat', color: 0x3a2560 },
    stats: { armor: 2, coldResistance: 20 },
});
