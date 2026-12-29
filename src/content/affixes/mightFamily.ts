import type { DamageType, StatusStat } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Might: more damage on any item, or something else on one that has the tag for it, as another choice of the
// same worth. Only weapons deal a type on their own, so a status is for the weapon that leaves it.

const family = { kind: 'prefix', family: 'might' } as const satisfies AffixFamily;

export const mighty = defineAffix({
    ...family,
    name: 'Mighty',
    rollsOn: { weapon: 'any', head: 'any' },
    tiers: [{ level: 1, min: 3, max: 5 }],
    grows: true,
    stats: (value) => ({ might: value }),
});

export const soothing = defineAffix({
    ...family,
    name: 'Soothing',
    rollsOn: { weapon: ['supporting'], head: ['supporting'] },
    tiers: [{ level: 1, min: 3, max: 5 }],
    grows: true,
    stats: (value) => ({ healingPower: value }),
});

/** Values are in percent. */
const strengthen = (name: string, type: Exclude<DamageType, 'life'>, min: number, max: number) =>
    defineAffix({
        ...family,
        name,
        rollsOn: { weapon: [type] },
        tiers: [
            { level: 1, min, max },
            // As wide as the first, right above it.
            { level: 6, min: max + 1, max: 2 * max - min },
        ],
        stats: (value) => ({ [`${type}Status` satisfies StatusStat]: value / 100 }),
    });

// Harm is only a part of what a weapon does, and losing control lasts a second or so, so these are larger.
export const serrated = strengthen('Serrated', 'physical', 15, 20);
export const blazing = strengthen('Blazing', 'fire', 15, 20);
export const virulent = strengthen('Virulent', 'nature', 15, 20);
export const thunderous = strengthen('Thunderous', 'static', 15, 20);
export const glacial = strengthen('Glacial', 'cold', 20, 30);
export const dizzying = strengthen('Dizzying', 'kinetic', 20, 30);
export const spellbinding = strengthen('Spellbinding', 'astral', 20, 30);
