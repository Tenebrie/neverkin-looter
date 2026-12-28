import type { DamageType } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Padding: a resistance against what most enemies deal, apart from the weather. Less of it than of those in
// `weather.ts`, as nearly every fight asks for it, and armor works against the same two.

const padding = {
    kind: 'prefix',
    family: 'padding',
    rollsOn: { torso: 'any', legs: 'any', back: 'any', hands: 'any', head: 'any' },
    tiers: [
        { level: 1, min: 10, max: 15 },
        { level: 6, min: 16, max: 20 },
    ],
} as const satisfies AffixFamily;

const against = (name: string, type: DamageType) =>
    defineAffix({ ...padding, name, stats: (value) => ({ [`${type}Resistance`]: value }) });

export const padded = against('Padded', 'physical');
export const cushioned = against('Cushioned', 'kinetic');
