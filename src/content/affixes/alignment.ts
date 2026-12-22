import type { DamageType } from '../../sim/api.ts';
import { defineAffix } from '../../sim/api.ts';

// Alignment: moves what the wearer deals to one type, rather than adding to it. A weapon's own type
// is weak and only fills what is left, so three of these make a spear 90% static. Values are in
// percent of what the wearer deals.

const align = (name: string, type: DamageType) =>
    defineAffix({
        name,
        kind: 'prefix',
        family: 'alignment',
        rollsOn: ['weapon', 'hands'],
        tiers: [{ level: 1, min: 30, max: 30 }],
        types: (value) => ({ [type]: value / 100 }),
    });

export const galvanised = align('Galvanised', 'static');
export const searing = align('Searing', 'fire');
export const rimed = align('Rimed', 'cold');
export const venomous = align('Venomous', 'nature');
export const leaden = align('Leaden', 'kinetic');
export const barbed = align('Barbed', 'physical');
