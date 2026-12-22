import { defineItem } from '../defineItem.ts';

/** Fewer than this many stacks only smoulder out. */
const LEAST = 5;
/** Fire damage for each stack of burning. */
const PER_STACK = 0.6;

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
    stats: { fireResistance: 15 },
    types: { fire: 0.3 },
    effect: 'Enemies that die burning go up in flames. The hotter they burned, the more fire damage around them, and the farther it reaches.',
    flavor: 'Whatever goes in comes out warmer. Its last owner learned this about their keys.',
    react: {
        kill(ctx, { target, had }) {
            const stacks = had['burning']?.stacks ?? 0;
            if (stacks < LEAST) return;
            const radius = 1.8 + stacks / 50;
            ctx.explode(target.position, radius, stacks * PER_STACK, { fire: 1 });
        },
    },
});
