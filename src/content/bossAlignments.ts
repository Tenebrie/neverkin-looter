import type { BuffDef, HarmfulType } from '../sim/api.ts';
import { damageTypes } from './damageTypes.ts';

// What a boss is full of, rolled for every rift. It deals this type with all it does by itself, takes
// its colours, and resists it.

/** How much of its own type a boss resists, in percent. */
const RESISTED = 40;

const align = (type: HarmfulType, name: string) =>
    ({
        name,
        icon: damageTypes[type].icon,
        description: `Deals ${damageTypes[type].name} damage, and resists it.`,
        theme: damageTypes[type].theme,
        vfx: { tints: true },
        types: { [type]: 1 },
        stats: { [`${type}Resistance`]: RESISTED },
    }) satisfies BuffDef;

export const bossAlignments = {
    fireAligned: align('fire', 'Smouldering'),
    coldAligned: align('cold', 'Frostbitten'),
    staticAligned: align('static', 'Crackling'),
    natureAligned: align('nature', 'Overgrown'),
    forceAligned: align('force', 'Unbound'),
    spiritAligned: align('spirit', 'Haunted'),
} satisfies Record<string, BuffDef>;

/** Which of them a rift rolls from. */
export const BOSS_ALIGNMENTS = [
    'fireAligned',
    'coldAligned',
    'staticAligned',
    'natureAligned',
    'forceAligned',
    'spiritAligned',
] as const satisfies readonly (keyof typeof bossAlignments)[];
