import type { AffixState } from '../../sim/api.ts';
import { defineAffix } from '../defineAffix.ts';

/** How many enemies it remembers, the latest ones. More than a fight has. */
const REMEMBERED = 256;

type Opened = AffixState & { hit: number[] };

/**
 * Rhythm: rewards spreading hits over a pack. The first hit on each enemy is followed by a share of
 * what it dealt again, of the same types, which the enemy's defences already had their say on.
 * Values are in percent.
 */
export const ofTheOpening = defineAffix<Opened>({
    name: 'of the Opening',
    kind: 'suffix',
    family: 'opening',
    rollsOn: { weapon: 'any', hands: 'any', head: 'any' },
    tiers: [{ level: 1, min: 40, max: 40 }],
    describe: (value) => `Deal ${value}% [[more]] damage with your [[Opening Strike]]`,
    state: { hit: [] },
    transient: true,
    react: {
        hit(ctx, { target, amount, types }) {
            if (ctx.state.hit.includes(target.id)) return;
            ctx.state.hit = [...ctx.state.hit, target.id].slice(-REMEMBERED);
            if (target.health > 0)
                ctx.damage(target, (amount * ctx.value) / 100, types, { defended: true });
        },
    },
});
