import type { PairShapes } from '../sim/api.ts';

/** A bolt darkens as it cools, which makes navy of the blue of cold. So this is lighter, and as bright as a yellow one. */
const ICE_BOLT = { hot: 0xffffff, main: 0xa4f0ff, deep: 0x1f7fd0 };

/** White-hot, as the orange of fire turns to a dull red as a bolt cools. The flames that it leaves have their own colours. */
const FIRE_BOLT = { hot: 0xfffaea, main: 0xff9a2e, deep: 0xc02a04 };

/**
 * What something looks like that is made of two types: which of them it has the shape of. It has the colours of the
 * other, unless it names some of its own. Physical is never the colour, as grey flames are only dull.
 */
export const pairShapes: PairShapes = {
    physical: {
        ...{ kinetic: 'physical', fire: 'physical', cold: 'physical', static: 'physical' },
        ...{ nature: 'physical', force: 'physical', spirit: 'physical', astral: 'physical' },
        life: 'physical',
    },
    kinetic: {
        ...{ fire: 'kinetic', cold: 'kinetic', static: 'kinetic', nature: 'kinetic' },
        ...{ force: 'kinetic', spirit: 'kinetic', astral: 'kinetic' },
        life: 'kinetic',
    },
    // A blue flame, a green one, and so on. But lightning sets the air on fire.
    fire: {
        static: { shape: 'static', theme: FIRE_BOLT, leaves: 'fire' },
        ...{ cold: 'fire', nature: 'fire', force: 'fire', spirit: 'fire' },
        ...{ astral: 'fire', life: 'fire' },
    },
    cold: {
        static: { shape: 'static', theme: ICE_BOLT },
        nature: 'nature',
        force: 'cold',
        spirit: 'spirit',
        astral: 'astral',
        life: 'cold',
    },
    static: {
        ...{ nature: 'static', force: 'static', spirit: 'static', astral: 'static' },
        life: 'static',
    },
    // Among them, silver leaves in the moonlight.
    nature: { force: 'nature', spirit: 'spirit', astral: 'nature', life: 'life' },
    // A nebula.
    force: { spirit: 'force', astral: 'astral', life: 'life' },
    // Northern lights.
    spirit: { astral: 'astral', life: 'spirit' },
    astral: { life: 'life' },
};
