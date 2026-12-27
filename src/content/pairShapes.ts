import type { PairShapes } from '../sim/api.ts';

/** A bolt darkens as it cools, which makes navy of the blue of cold. So this is lighter, and as bright as a yellow one. */
const ICE_BOLT = { hot: 0xffffff, main: 0xa4f0ff, deep: 0x1f7fd0 };

/**
 * What something looks like that is made of two types: which of them it has the shape of. It has the colours of the
 * other,
 * unless it names some of its own. Physical is never the colour, as grey flames are only dull.
 */
export const pairShapes: PairShapes = {
    physical: {
        ...{ kinetic: 'physical', fire: 'physical', cold: 'physical', static: 'physical' },
        ...{ nature: 'physical', force: 'physical', spirit: 'physical', life: 'physical' },
    },
    kinetic: {
        ...{ fire: 'kinetic', cold: 'kinetic', static: 'kinetic', nature: 'kinetic' },
        ...{ force: 'kinetic', spirit: 'kinetic', life: 'kinetic' },
    },
    // A blue flame, a green one, and so on.
    fire: {
        ...{ cold: 'fire', static: 'static', nature: 'fire', force: 'fire', spirit: 'fire' },
        life: 'fire',
    },
    cold: {
        static: { shape: 'static', theme: ICE_BOLT },
        nature: 'nature',
        force: 'cold',
        spirit: 'spirit',
        life: 'cold',
    },
    static: { nature: 'static', force: 'static', spirit: 'static', life: 'static' },
    nature: { force: 'nature', spirit: 'spirit', life: 'life' },
    force: { spirit: 'force', life: 'life' },
    spirit: { life: 'spirit' },
};
