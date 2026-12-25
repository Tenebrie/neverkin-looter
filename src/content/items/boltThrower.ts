import { defineHigherBase } from '../defineHigherBase.ts';
import { nailGun } from './nailGun.ts';

export const boltThrower = defineHigherBase(nailGun, {
    name: 'Bolt Thrower',
    flavor: 'The manual says to press it firmly against the wall first. Nobody has the manual.',
    image: {
        alt: 'A heavy, oversized bolt-setting tool shaped like a pistol, seen from the side, the thick muzzle pointing right and the grip pointing down. A massive block of dark gunmetal with chipped white and black hazard stripes, a fat steel barrel with a wide round collar at its mouth and the blunt tip of a hexagonal bolt sticking out, a big coiled recoil spring along the top, and a grip wrapped in dark leather.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    wornModel: { name: 'handgun', color: 0x4d5560, trim: 0xd8d4c8 },
});
