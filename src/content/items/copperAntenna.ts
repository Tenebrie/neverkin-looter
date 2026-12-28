import { defineItem } from '../defineItem.ts';

/**
 * The plain hits of fire whose heat each strike leaves, whatever the strike itself deals. A plain hit fills 15% of it, so the
 * third strike sets anyone on fire, or the second with some help.
 */
const HITS = 3;

/** A headband with a rod on top, wound in copper. It calls the lightning down hotter. */
export const copperAntenna = defineItem({
    name: 'Copper Antenna',
    wornOn: 'head',
    shape: ['#', '#'],
    // As a unique, among uniques.
    drop: 1,
    wornModel: { name: 'headband', color: 0x66666a, trim: 0xa05a34 },
    icon: 'M2 46 Q12 34 22 46 L18 46 Q12 39 6 46 Z M11 9 L13 9 L13 40 L11 40 Z M12 1 A4 4 0 1 1 11.99 1 Z',
    image: {
        alt:
            'A wide curved headband of worn grey fabric, shaped like an upside-down U as if around an ' +
            'invisible head. From its top, a thin metal rod stands straight up, wound tightly with bright ' +
            'copper wire and topped with a small glass bulb, where a tiny spark of lightning jumps.',
        style: 'facetedFantasy',
        seed: 31,
        size: 512,
    },
    stats: { armor: 1, staticResistance: 15 },
    types: { static: 0.3 },
    effect: `Your [[Lightning]] also leaves the [[Heat]] of ${HITS} fire hits`,
    flavor: 'Pulled off a rooftop radio that only plays thunder now',
    hint: 'It would like the weather to be worse',
    react: {
        hit(ctx, { target, cause }) {
            if (cause === 'strike') ctx.afflict(target, { fire: HITS * ctx.plainHit('fire') });
        },
    },
});
