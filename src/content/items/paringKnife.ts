import { defineItem } from '../defineItem.ts';

/** Meant for apples. */
export const paringKnife = defineItem({
    name: 'Paring Knife',
    wornOn: 'weapon',
    shape: ['#', '#'],
    icon: 'M12 2 Q18 10 16 26 L8 26 Q8 12 12 2 Z M5 26 L19 26 L19 29 L5 29 Z M9 29 L15 29 L15 45 Q12 47 9 45 Z',
    damage: { min: 2, max: 4 },
});
