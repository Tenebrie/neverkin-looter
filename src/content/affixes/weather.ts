import type { DamageType } from '../../sim/api.ts';
import { defineAffix } from '../defineAffix.ts';

// Weather: a resistance of one type, which its word says.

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
        tiers: [{ level: 1, min: 15, max: 25 }],
        stats: (value) => ({ [`${type}Resistance`]: value }),
    });

export const insulated = proof('Insulated', 'static');
export const fireproof = proof('Fireproof', 'fire');
export const lined = proof('Lined', 'cold');
export const scrubbed = proof('Scrubbed', 'nature');
