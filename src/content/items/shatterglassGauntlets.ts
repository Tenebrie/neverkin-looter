import { defineItem } from '../defineItem.ts';

/** The most of a frozen enemy's health that the shards can deal. */
const SHARE = 1 / 7;
/** So that a frozen boss doesn't take the room with it. */
const MOST = 60;
const RADIUS = 2.6;

/** Knuckles of old windscreen glass. Ice breaks on them the way it should break on a road. */
export const shatterglassGauntlets = defineItem({
    name: 'Shatterglass Gauntlets',
    wornOn: 'hands',
    shape: ['##', '##'],
    // As a unique, among uniques.
    drop: 1,
    wornModel: { name: 'gauntlets', color: 0x3a312c, trim: 0x7fae9c },
    icon:
        'M3 22 L3 9 L6 5 L18 5 L20 9 L20 22 Z M7 5 L9 1 L11 5 Z M13 5 L16 1.5 L16 5 Z ' +
        'M28 22 L28 9 L30 5 L42 5 L45 9 L45 22 Z M32 5 L32 1.5 L35 5 Z M37 5 L39 1 L41 5 Z ' +
        'M3 17 L20 17 L20 19 L3 19 Z M28 17 L45 17 L45 19 L28 19 Z',
    image: {
        alt:
            'A single heavy work gauntlet for a left hand, lying on its side with the fingers pointing right. ' +
            'Scuffed dark leather, stitched and patched, with jagged shards of thick green-tinted car windscreen ' +
            'glass riveted over the knuckles like teeth. Frost creeps over the glass and the cuff, and a faint ' +
            'pale blue cold glows in the cracks.',
        style: 'facetedFantasy',
        seed: 30,
        size: 512,
    },
    stats: { armor: 2, coldResistance: 10 },
    types: { cold: 0.4 },
    effect: `Hitting a frozen enemy shatters it. It thaws at once, and the shards deal cold damage around it, worth a seventh of its health, up to ${MOST}.`,
    flavor: 'A glassblower’s oven gloves, from the night the furnace froze over.',
    react: {
        hit(ctx, { target }) {
            if (ctx.stacksOf(target, 'frozen') === 0) return;
            ctx.take(target, 'frozen');
            const amount = Math.min(MOST, ctx.maxHealthOf(target) * SHARE);
            ctx.explode(target.position, RADIUS, amount, { cold: 1 }, 'shatter');
        },
    },
});
