import type { DamageType } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Alignment: moves what the wearer deals to one type, rather than adding to it. A weapon's own type
// is weak and only fills what is left, so three of these on weapons and gloves make a spear 90% static. Values are in
// percent of what the wearer deals. It also builds up the status of its type, so that it does something for
// those who deal nothing else already.

/** The percent more buildup that comes with it. */
const BUILD_UP = 10;

type Slots = NonNullable<AffixFamily['rollsOn']>;

const align = (name: string, type: DamageType, share: number, rollsOn: Slots) =>
    defineAffix({
        name,
        kind: 'prefix',
        family: 'alignment',
        rollsOn,
        tiers: [{ level: 1, min: share, max: share }],
        types: (value) => ({ [type]: value / 100 }),
        // As much more as Affix Power raises the alignment.
        stats: (value) => ({ [`${type}BuildUp`]: Math.round((BUILD_UP * value) / share) / 100 }),
    });

const alignArms = (name: string, type: DamageType) =>
    align(name, type, 30, { weapon: 'any', hands: 'any' });
/** More than on anything else, so that a hat, gloves and a weapon can make everything one type. */
const alignHat = (name: string, type: DamageType) => align(name, type, 40, { head: 'any' });

export const galvanised = alignArms('Galvanised', 'static');
export const searing = alignArms('Searing', 'fire');
export const rimed = alignArms('Rimed', 'cold');
export const venomous = alignArms('Venomous', 'nature');
export const leaden = alignArms('Leaden', 'kinetic');
export const barbed = alignArms('Barbed', 'physical');

export const galvanisedHat = alignHat('Galvanised', 'static');
export const searingHat = alignHat('Searing', 'fire');
export const rimedHat = alignHat('Rimed', 'cold');
export const venomousHat = alignHat('Venomous', 'nature');
export const leadenHat = alignHat('Leaden', 'kinetic');
export const barbedHat = alignHat('Barbed', 'physical');
