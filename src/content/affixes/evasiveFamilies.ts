import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// For feet and hooves, besides how fast they are. Values are in percent.

const onFeet = {
    kind: 'prefix',
    rollsOn: { feet: 'any', hooves: 'any' },
} as const satisfies AffixFamily;

export const light = defineAffix({
    ...onFeet,
    name: 'Light',
    family: 'dodging',
    tiers: [
        { level: 1, min: 10, max: 15 },
        { level: 6, min: 16, max: 20 },
    ],
    stats: (value) => ({ dodgeRecovery: value / 100 }),
});

export const quiet = defineAffix({
    ...onFeet,
    name: 'Quiet',
    family: 'stealth',
    tiers: [
        { level: 1, min: 20, max: 30 },
        { level: 6, min: 31, max: 40 },
    ],
    stats: (value) => ({ stealth: value / 100 }),
});
