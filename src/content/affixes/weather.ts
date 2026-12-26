import type { DamageType } from '../../sim/api.ts';
import { defineAffix } from '../defineAffix.ts';

// Weather: a resistance of one type, which its word says, or a little of all that weather brings.

const proof = (name: string, type: DamageType) =>
    defineAffix({
        name,
        kind: 'prefix',
        family: 'weather',
        rollsOn: {
            head: 'any',
            torso: 'any',
            legs: 'any',
            back: 'any',
            feet: 'any',
            hooves: 'any',
        },
        tiers: [
            { level: 1, min: 15, max: 25 },
            { level: 6, min: 26, max: 35 },
        ],
        stats: (value) => ({ [`${type}Resistance`]: value }),
    });

export const insulated = proof('Insulated', 'static');
export const fireproof = proof('Fireproof', 'fire');
export const lined = proof('Lined', 'cold');
export const scrubbed = proof('Scrubbed', 'nature');

/** Off a duck's back. */
export const anatine = defineAffix({
    name: 'Anatine',
    kind: 'prefix',
    family: 'weather',
    rollsOn: { torso: 'any', legs: 'any' },
    tiers: [
        { level: 1, min: 4, max: 6 },
        { level: 6, min: 7, max: 9 },
    ],
    stats: (value) => ({
        staticResistance: value,
        fireResistance: value,
        coldResistance: value,
        natureResistance: value,
    }),
});
