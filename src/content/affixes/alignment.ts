import type { AffixDef, DamageType } from '../../sim/api.ts';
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

/** What each is called, by the id that items keep. A new type needs one line here, and has it on everything then. */
const ALIGNMENTS = {
    galvanised: ['Galvanised', 'static'],
    searing: ['Searing', 'fire'],
    rimed: ['Rimed', 'cold'],
    venomous: ['Venomous', 'nature'],
    leaden: ['Leaden', 'kinetic'],
    barbed: ['Barbed', 'physical'],
    moonlit: ['Moonlit', 'astral'],
} as const satisfies Record<string, readonly [name: string, type: DamageType]>;

type Id = keyof typeof ALIGNMENTS;
const entries = Object.entries(ALIGNMENTS);

/** All of them. That of a hat has an id of its own, such as `searingHat`. */
export const alignments: Readonly<Record<Id | `${Id}Hat`, AffixDef>> = Object.fromEntries([
    ...entries.map(([id, [name, type]]) => [
        id,
        align(name, type, 30, { weapon: 'any', hands: 'any' }),
    ]),
    // More than on anything else, so that a hat, gloves and a weapon can make everything one type.
    ...entries.map(([id, [name, type]]) => [`${id}Hat`, align(name, type, 40, { head: 'any' })]),
]) as Record<Id | `${Id}Hat`, AffixDef>;
