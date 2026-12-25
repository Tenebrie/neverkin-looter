import { defineAffix } from '../defineAffix.ts';

/** Recovery: health from hitting, strong against bosses. Values are in percent. */
export const vampiric = defineAffix({
    name: 'Vampiric',
    kind: 'prefix',
    family: 'vampirism',
    rollsOn: { weapon: 'any', hands: 'any', head: 'any' },
    tiers: [{ level: 1, min: 3, max: 3 }],
    stats: (value) => ({ vampirism: value / 100 }),
});
