import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

/** Long enough to need both hands. */
export const ashSpear = defineItem({
    name: 'Ash Spear',
    wornOn: 'weapon',
    fills: 2,
    shape: ['#', '#', '#', '#'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon: 'M11 18 L13 18 L13 94 L11 94 Z M12 2 Q18 12 15 20 L9 20 Q6 12 12 2 Z M9 20 L15 20 L15 24 L9 24 Z',
    image: {
        alt: 'A long, plain spear standing upright with the point at the top: a straight shaft of pale ash wood, worn smooth and dark where the hands hold it, and a leaf-shaped steel head, hand-forged and nicked, lashed on with wire and cord.',
        style: 'facetedFantasy',
        seed: 30,
        size: 512,
    },
    wornModel: { name: 'spear', color: 0x6fca4f },
    weapon: {
        ...{ kind: 'spear', fights: 'melee', power: 'attack' },
        damage: { min: 4, max: 7 },
        speed: 0.95,
    },
    // Every spear has it from this one: wood remembers that it was a tree.
    weakType: 'nature',
    stats: { spellPower: 10 },
});
