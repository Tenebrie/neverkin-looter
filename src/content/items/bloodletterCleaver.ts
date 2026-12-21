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
    icon: 'M3 3 L21 3 L21 19 Q12 23 3 19 Z M16 6 L19 6 L19 9 L16 9 Z M10 24 L14 24 L14 46 L10 46 Z',
    theme: { hot: 0xff8a7a, main: 0xb01424, deep: 0x3a0408 },
    damage: { min: 3, max: 6 },
    speed: 0.9,
    types: { physical: 1 },
    stats: { precision: 0.1 },
    effect: 'Critical hits on a bleeding enemy tear the wounds open: everything they would still bleed comes out at once, twice over.',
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
