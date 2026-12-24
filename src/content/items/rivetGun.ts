import { defineHigherBase } from '../defineHigherBase.ts';
import { flarePistol } from './flarePistol.ts';

export const rivetGun = defineHigherBase(flarePistol, {
    name: 'Rivet Gun',
    flavor: 'It built half the harbour. The rivets still come out red hot.',
    image: {
        alt: 'A heavy old shipyard rivet gun seen from the side, the barrel pointing right and the grip pointing down. A stout cast-iron body with chipped yellow paint, a thick ribbed steel barrel whose muzzle glows red hot, a brass pressure gauge on top, a short coiled air hose, and a grip wrapped in leather.',
        style: 'facetedFantasy',
        seed: 2,
        size: 512,
    },
    wornModel: { name: 'rivetGun', color: 0xd0a02c, trim: 0x4a3626 },
});
