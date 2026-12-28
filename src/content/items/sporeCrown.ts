import { defineItem } from '../defineItem.ts';

/** Less is cleared before it spreads. */
const LEAST = 50;
/** What each enemy nearby catches of the poison. */
const SHARE = 0.5;
const RADIUS = 3;

/** A ring of mushrooms that grew around a forgotten hat. The hat is gone. */
export const sporeCrown = defineItem({
    name: 'Spore Crown',
    wornOn: 'head',
    shape: ['##'],
    // As a unique, among uniques.
    drop: 1,
    wornModel: { name: 'crown', color: 0x4c5c36, trim: 0xb5a384 },
    icon:
        'M4 16 L44 16 L44 22 L4 22 Z M5 16 Q5 8 11 8 Q17 8 17 16 Z ' +
        'M18 16 Q18 3 24 3 Q30 3 30 16 Z M31 16 Q31 8 37 8 Q43 8 43 16 Z',
    image: {
        alt:
            'A crown to wear on the head: a round circlet of moss and white fungal threads, seen from the ' +
            'front and slightly above so that its empty middle shows. Small pale brown and cream mushrooms ' +
            'grow all around the circlet like the points of a crown, the tallest at the front. Faint green ' +
            'spores drift up from the gills.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    stats: { armor: 1, natureResistance: 15 },
    types: { nature: 0.3 },
    effect: '[[Poisoned]] enemies burst after you land a [[killing blow]], and leave half of their poison on enemies nearby',
    flavor: 'A paper party crown, forgotten in a damp cellar for thirteen years. Something grew fond of it.',
    hint: 'Something grew where a hat used to be',
    react: {
        killOrAssist(ctx, { target, had }) {
            const poison = had['poisoned']?.stacks ?? 0;
            if (poison < LEAST) return;
            ctx.show(target.position, RADIUS, 'nature', 'burst');
            for (const enemy of ctx.opponentsNear(target.position, RADIUS)) {
                ctx.give(enemy, 'poisoned', Math.round(poison * SHARE));
            }
        },
    },
});
