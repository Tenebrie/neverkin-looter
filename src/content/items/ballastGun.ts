import { HIGHER_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

/** Two handguns in one, for whoever dares to walk up to them. There is none before these levels. */
export const ballastGun = defineItem({
    name: 'Ballast Gun',
    flavor: 'Ballast keeps a ship upright. This does the opposite.',
    image: {
        alt: 'A short, heavy double-barrelled scattergun made from ship parts, lying level and seen from the side, the barrels pointing right and the wooden stock on the left. Two wide sawn-off lengths of grey-blue ship pipe side by side with flared mouths, held together by a brass hose clamp and an iron band, a stout iron breech with two hammers, a wooden fore-end, and a stock cut from a red-brown deck plank and bound with tarred rope. A few round pebbles of gravel spill from the mouths of the barrels.',
        style: 'facetedFantasy',
        seed: { pc: 2 },
        size: 512,
    },
    wornOn: 'weapon',
    fills: 2,
    shape: ['###', '###'],
    drop: 1,
    dropLevels: HIGHER_LEVELS,
    icon:
        'M28 12 L64 12 L64 9 L70 9 L70 18 L28 18 Z M28 20 L70 20 L70 28 L64 28 L64 26 L28 26 Z ' +
        'M34 28 L56 28 L54 33 L34 33 Z M20 8 L24 8 L27 14 L27 28 L20 28 L4 42 L2 28 L17 17 Z ' +
        'M20 30 L30 30 L30 36 L21 36 Z',
    wornModel: { name: 'ballastGun', color: 0x5f6b70, trim: 0x7a4a2c },
    weapon: {
        ...{ kind: 'shotgun', fights: 'ranged', power: 'attack' },
        damage: { min: 24, max: 36 },
        // Half as much again if all of them hit, and as much as one shot if four do.
        pellets: { count: 6, less: 0.75 },
        speed: 0.75,
    },
    weakType: 'kinetic',
});
