import type { AffixState } from '../../sim/api.ts';
import { defineAffix } from '../defineAffix.ts';

/** The most it heals in a second, as a share of maximum health. Far above what usual hits bring. */
const MOST = 0.1;

type Drunk = AffixState & { since: number; healed: number };

/** Recovery: health from hitting, strong against bosses. Values are in percent. */
export const ofTheLeech = defineAffix<Drunk>({
    name: 'of the Leech',
    kind: 'suffix',
    family: 'leech',
    rollsOn: { weapon: 'any', hands: 'any', head: 'any' },
    tiers: [{ level: 1, min: 3, max: 3 }],
    describe: (value) => `Restore ${value}% of damage dealt as health`,
    details: `Up to ${MOST * 100}% of your maximum health a second`,
    state: { since: 0, healed: 0 },
    transient: true,
    react: {
        hit(ctx, { amount }) {
            const { state } = ctx;
            // A world that started over has its time start over too.
            if (ctx.now - state.since >= 1 || ctx.now < state.since)
                Object.assign(state, { since: ctx.now, healed: 0 });
            const healing = Math.min(
                (amount * ctx.value) / 100,
                ctx.maxHealthOf(ctx.wearer) * MOST - state.healed,
            );
            if (healing <= 0) return;
            state.healed += healing;
            ctx.heal(ctx.wearer, healing);
        },
    },
});
