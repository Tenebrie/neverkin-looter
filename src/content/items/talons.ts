import { defineItem } from '../defineItem.ts';
import { FEET_SPEED } from '../feetSpeed.ts';

/** Part of the bird body, see `SlotDef.grows`. It never drops, and nothing takes it off. */
export const talons = defineItem({
    name: 'Talons',
    wornOn: 'talons',
    shape: ['##', '##'],
    unique: true,
    // A foot from above: three toes ahead and one behind, each with its claw a little apart.
    icon:
        'M21 13 L27 13 Q29 18 28 24 L34 17 L39 21 Q36 27 30 31 Q29 34 27 37 L21 37 Q19 34 18 31 Q12 27 9 21 L14 17 L20 24 Q19 18 21 13 Z ' +
        'M21 11 Q20 5 25 1 Q29 6 27 11 Z M35 15 Q38 9 46 9 Q45 16 40 19 Z ' +
        'M13 15 L8 19 Q3 16 2 9 Q10 9 13 15 Z M21 39 L27 39 Q28 44 23 47 Q20 44 21 39 Z',
    image: {
        alt: 'The foot of an eagle, seen from the side: a sturdy upper leg covered in smooth brown feathers that lie flat over each other and taper down to the ankle, below it grey-yellow scaly skin, three strong toes spread out ahead to the left and one single toe pointing back to the right, each ending in a long, curved, glossy black claw.',
        style: 'facetedFantasy',
        seed: 12,
        size: 512,
    },
    stats: { movementSpeed: FEET_SPEED, attackDamage: 1 },
    flavor: 'Unlike others, you don’t wear shoes. That does not mean you don’t have feet',
});
