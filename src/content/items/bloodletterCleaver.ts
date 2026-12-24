import { getBleedingLeft } from '../ailments.ts';
import { defineItem } from '../defineItem.ts';

/** Fewer stacks aren't worth a blood-red number. */
const LEAST = 20;
/** How much more the bleeding deals, all at once. */
const BURST = 2;

/** A butcher's, with a notch in the spine that catches on things. */
export const bloodletterCleaver = defineItem({
    name: 'Bloodletter Cleaver',
    wornOn: 'weapon',
    shape: ['#', '#'],
    // As a unique, among uniques.
    drop: 1,
    icon: 'M3 3 L21 3 L21 19 Q12 23 3 19 Z M16 6 L19 6 L19 9 L16 9 Z M10 24 L14 24 L14 46 L10 46 Z',
    theme: { hot: 0xff8a7a, main: 0xb01424, deep: 0x3a0408 },
    image: {
        alt:
            "A butcher's meat cleaver standing upright, the blade at the top and the handle pointing down. " +
            'A heavy rectangular steel blade with a dark worn patina and a hole in its corner, and a small ' +
            'hooked notch cut into the spine. The wooden handle is wrapped in old black electrical tape, and ' +
            'dark red blood stains the edge.',
        style: 'facetedFantasy',
        seed: 30,
        size: 512,
    },
    wornModel: { name: 'cleaver', color: 0x8a7f80, trim: 0x232024 },
    weapon: {
        ...{ kind: 'sword', fights: 'melee', power: 'attack' },
        damage: { min: 9, max: 12 },
        speed: 0.9,
    },
    weakType: 'physical',
    stats: { precision: 0.1 },
    effect: 'Critical hits on a bleeding enemy tear the wounds open: everything they would still bleed comes out at once, twice over.',
    flavor: 'The butcher sold the shop. The cleaver refused to leave.',
    react: {
        hit(ctx, { target, critical }) {
            if (!critical) return;
            const stacks = ctx.stacksOf(target, 'wounded');
            if (stacks < LEAST) return;
            ctx.take(target, 'wounded');
            ctx.show(target.position, 1.2, 'physical', 'burst');
            // Quiet, or the burst would open the wounds again that it just tore.
            ctx.damage(target, getBleedingLeft(stacks) * BURST, { physical: 1 }, { quiet: true });
        },
    },
});
