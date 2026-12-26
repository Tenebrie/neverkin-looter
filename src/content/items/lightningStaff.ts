import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

/** Its worth is its spell power. What it deals as a stick is for skills that insist on hitting. */
export const lightningStaff = defineItem({
    name: 'Lightning Staff',
    flavor: 'A lightning rod from a ship that was never struck twice. Once was enough.',
    image: {
        alt: 'A tall staff standing upright, made from the lightning rod of a ship: a shaft of dark, salt-worn wood with a thick copper wire wound around it from end to end, green with age, a white porcelain insulator below the top, and a forked copper tip scorched black, with a small yellow spark between its points.',
        style: 'facetedFantasy',
        seed: 3,
        size: 512,
    },
    wornOn: 'weapon',
    fills: 2,
    shape: ['#', '#', '#', '#'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon:
        'M11 26 L13 26 L13 94 L11 94 Z M7 20 L17 20 L16 26 L8 26 Z ' +
        'M11 20 L11 14 Q4 12 5 2 L7 2 Q7 10 12 11 Q17 10 17 2 L19 2 Q20 12 13 14 L13 20 Z ' +
        'M13 2 L10 6 L12 6 L11 9 L14.5 5 L12.5 5 Z',
    wornModel: { name: 'staff', color: 0x5a4632, trim: 0xa05a34 },
    weapon: {
        ...{ kind: 'staff', fights: 'ranged', power: 'spell' },
        damage: { min: 3, max: 4 },
        speed: 0.9,
    },
    types: { static: 0.5 },
    weakType: 'static',
    stats: { spellPower: 16 },
});
