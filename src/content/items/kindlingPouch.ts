import { getHarmLeft } from '../../sim/api.ts';
import { defineItem } from '../defineItem.ts';

/** Less burning than this only smoulders out. */
const LEAST = 1;
/** Fire damage for all that would still have burned. */
const SHARE = 1.2;

/** Dry moss, wood shavings and a striker. Whatever catches near it, catches well. */
export const kindlingPouch = defineItem({
    name: 'Kindling Pouch',
    wornOn: 'waist',
    shape: ['#'],
    // As a unique, among uniques.
    drop: 1,
    wornModel: { name: 'pouchBelt', color: 0x6e6048, trim: 0x55683a },
    icon: 'M5 10 Q3 22 12 22 Q21 22 19 10 Z M6 7 L18 7 L18 9 L6 9 Z M12 6 C9 4 11 2 12 0.5 C13 3 16 4 12 6 Z',
    image: {
        alt:
            'A small drawstring pouch of patched, soot-stained waxed canvas, tied shut with a leather cord. ' +
            'Dry green moss and curled wood shavings poke out of its mouth, and an old steel fire striker ' +
            'hangs from the cord. A few orange embers glow warmly in the moss.',
        style: 'facetedFantasy',
        seed: 30,
        size: 512,
    },
    stats: { armor: 1, fireResistance: 15 },
    types: { fire: 0.3 },
    effect: `[[Burning]] enemies explode after you land a [[killing blow]], for ${SHARE * 100}% of the damage that Burning had left as fire damage. The more, the farther it reaches.`,
    flavor: 'Whatever goes in comes out warmer. Its last owner learned this about their keys.',
    hint: 'Some fires don’t end with whoever they started on',
    react: {
        killOrAssist(ctx, { target, had }) {
            const burning = getHarmLeft(had['burning']);
            if (burning < LEAST) return;
            const radius = Math.min(4, 1.8 + burning / 25);
            ctx.explode(target.position, radius, burning * SHARE, { fire: 1 });
        },
    },
});
