import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Evasion: how many charges there are, how soon they are back, and what isn't worth one. How strong each is comes from
// clothes and Slippery, see `guardFamily.ts`. They do nothing for someone without any evasion.

const evasion = { kind: 'prefix', family: 'evasion' } as const satisfies AffixFamily;

export const nimble = defineAffix({
    ...evasion,
    name: 'Nimble',
    rollsOn: { feet: 'any', hooves: 'any' },
    tiers: [{ level: 1, min: 1, max: 1 }],
    stats: (value) => ({ evasionCharges: value }),
});

/** Values are in percent. */
export const springy = defineAffix({
    ...evasion,
    name: 'Springy',
    rollsOn: { feet: 'any', hooves: 'any', waist: 'any' },
    tiers: [
        { level: 1, min: 20, max: 30 },
        { level: 6, min: 31, max: 45 },
    ],
    stats: (value) => ({ evasionRecovery: value / 100 }),
});

/** Saves the charges for what is worth evading, as a pack of rats would use them all up. */
export const unbothered = defineAffix({
    ...evasion,
    name: 'Unbothered',
    rollsOn: { head: 'any', hands: 'any' },
    tiers: [{ level: 1, min: 3, max: 5 }],
    grows: true,
    stats: (value) => ({ evasionThreshold: value }),
});
