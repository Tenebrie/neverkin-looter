import type { DamageType } from '../../sim/api.ts';
import { defineAffix } from '../../sim/api.ts';

// Weather: a resistance of one type, which its word says.

const proof = (name: string, type: DamageType) =>
    defineAffix({
        name,
        kind: 'prefix',
        family: 'weather',
        rollsOn: ['head', 'torso', 'legs', 'back', 'feet', 'hooves'],
        tiers: [{ level: 1, min: 15, max: 25 }],
        stats: (value) => ({ [`${type}Resistance`]: value }),
    });

export const insulated = proof('Insulated', 'static');
export const fireproof = proof('Fireproof', 'fire');
export const lined = proof('Lined', 'cold');
export const scrubbed = proof('Scrubbed', 'nature');
