import type { GlossaryEntry, Theme } from '../sim/api.ts';

// Words that tooltips explain when clicked, for what no skill, buff, item or damage type owns. Stats
// go by their own names, so that the character sheet finds them.

/** A sword, point up and to the right, for what grows with the weapon. */
export const ATTACK_ICON =
    'M21.5 2.5 L20.2 8 L11 17.2 L6.8 13 L16 3.8 Z ' +
    'M4.6 13.4 L6.4 11.6 L12.4 17.6 L10.6 19.4 Z ' +
    'M6.6 16.2 L7.8 17.4 L4.4 20.8 L3.2 19.6 Z ' +
    'M1.6 21.4 A1.4 1.4 0 1 0 4.4 21.4 A1.4 1.4 0 1 0 1.6 21.4 Z';

/** A four-pointed spark with a small one beside it, for what grows with spell power. */
export const SPELL_ICON =
    'M11 2 C11.8 8.6 14.4 11.2 21 12 C14.4 12.8 11.8 15.4 11 22 C10.2 15.4 7.6 12.8 1 12 C7.6 11.2 10.2 8.6 11 2 Z ' +
    'M19.5 1.5 C19.8 3.6 20.4 4.2 22.5 4.5 C20.4 4.8 19.8 5.4 19.5 7.5 C19.2 5.4 18.6 4.8 16.5 4.5 C18.6 4.2 19.2 3.6 19.5 1.5 Z';

const ATTACK_THEME: Theme = { hot: 0xffe2c2, main: 0xffad6a, deep: 0x7a3a10 };
const SPELL_THEME: Theme = { hot: 0xe6ecff, main: 0xa6b6ff, deep: 0x2a3480 };

export const glossary = {
    attackDamage: {
        name: 'Attack damage',
        description:
            'What weapons roll, and attack damage from everything else on top. Attacks deal a share of it, such as 110%.',
        icon: ATTACK_ICON,
        theme: ATTACK_THEME,
    },
    spellPower: {
        name: 'Spell power',
        description: 'Spells deal a share of it, such as 80%.',
        icon: SPELL_ICON,
        theme: SPELL_THEME,
    },
    attackSpeed: {
        name: 'Attack speed',
        description:
            'How fast weapons swing. Attacks are that much faster to use, and two weapons are faster than one.',
    },
    precision: {
        name: 'Precision',
        description: 'The chance that a hit is a critical hit.',
    },
    ferocity: {
        name: 'Ferocity',
        description: 'How much more a critical hit deals. At +50%, it deals half as much again.',
    },
    criticalHit: {
        name: 'Critical hit',
        description:
            'A hit that deals more than usual, by your ferocity. Precision is the chance of one.',
    },
    haste: {
        name: 'Haste',
        description: 'Makes skills faster to use, from the wind-up to the recovery.',
    },
    tempo: {
        name: 'Tempo',
        description: 'Makes cooldowns recover faster. At +100%, twice as fast.',
    },
    movementSpeed: {
        name: 'Movement speed',
        description: 'How much faster you walk.',
    },
    moreDamage: {
        name: 'More damage',
        description:
            'Multiplies all your damage, after everything that increases it. Two sources multiply each other: 20% more and 20% more come to 44% more.',
    },
    dodgeRecovery: {
        name: 'Dodge recovery',
        description: 'Makes the dodge recover faster, on top of tempo.',
    },
    stealth: {
        name: 'Stealth',
        description: 'Sleeping monsters let you come that much closer before they wake.',
    },
    armor: {
        name: 'Armor',
        description:
            'Takes damage off every physical and kinetic hit, a larger share of small hits than of large ones.',
    },
    resistance: {
        name: 'Resistance',
        description:
            'Takes away a share of each hit of its type, and all of it at 100. It wears down by what it takes, and refills after a few seconds without such hits.',
    },
    ally: {
        name: 'Ally',
        description:
            'You and every other player. You are your own ally, unless a text says another ally or another player.',
    },
    barrier: {
        name: 'Barrier',
        description:
            'A second bar over health, which hits empty first. It fills up again after 4 s without a hit.',
    },
    regeneration: {
        name: 'Regeneration',
        description: 'Health regained every second. It also refills resistances faster.',
    },
    fortitude: {
        name: 'Fortitude',
        description: 'Makes each point of resistance hold more damage before it wears down.',
    },
    restoration: {
        name: 'Restoration',
        description: 'Makes worn-down resistances refill faster.',
    },
    alignment: {
        name: 'Alignment',
        description:
            'The types your damage is made of. 30% Fire alignment makes 30% of what you deal fire. If yours add up to more than 100%, they share it out.',
    },
    weakAlignment: {
        name: 'Weak alignment',
        description:
            'What a weapon deals on its own. It only fills what your other alignment leaves of 100%: a spear with 30% Fire alignment deals 70% physical, and none once you reach 100%.',
    },
    status: {
        name: 'Status',
        description:
            'What a damage type leaves on whoever it hits, such as Burning, Chilled or Frozen, Static build-up or Shocked. Each type counts once.',
    },
    buildUp: {
        name: 'Build-up',
        description:
            'How much of its status a hit of a type leaves: wounds for physical, a daze for kinetic, burning for fire, chill for cold, static build-up for static and poison for nature.',
        // Static build-up is a status of its own, and the word is everywhere in its text.
        onlyWhereMarked: true,
    },
    heavy: {
        name: 'Heavy',
        description:
            'Pushed and dragged only half as far, and never interrupted by it. Pushes wear down its stamina instead, and when that runs out, it is broken.',
    },
    lightning: {
        name: 'Lightning',
        description:
            'Strikes whoever is shocked when their static build-up fills: static damage to them and everyone near them, for the spell power of whoever filled it. It leaves no effects of its own.',
    },
} satisfies Record<string, GlossaryEntry>;
