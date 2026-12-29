import { HEAVY } from './attacks/weaponAttacks.ts';
import type { GlossaryEntry, HarmfulType, StatName, Theme } from '../sim/api.ts';
import {
    ASSIST_SECONDS,
    BARRIER,
    COMPOSURE,
    EVASION,
    LEVELS_TO_DOUBLE,
    MOST_VAMPIRISM,
    RESISTANCE_PAUSE,
} from '../sim/api.ts';
import { STATIC_NUMBERS } from './ailments.ts';
import { PRESENCE, words } from './gameWords.ts';
import { SAP_PER_SECOND } from './treeSap.ts';

// Words that tooltips explain when clicked, for what no skill, buff, item or damage type owns. Stats
// go by their own names, so that the character sheet finds them.

/** A sword, point up and to the right, for what grows with the weapon. */
export const ATTACK_ICON =
    'M21.5 1.85 L20.2 7.35 L11 16.55 L6.8 12.35 L16 3.15 Z ' +
    'M4.6 12.75 L6.4 10.95 L12.4 16.95 L10.6 18.75 Z ' +
    'M6.6 15.55 L7.8 16.75 L4.4 20.15 L3.2 18.95 Z ' +
    'M1.6 20.75 A1.4 1.4 0 1 0 4.4 20.75 A1.4 1.4 0 1 0 1.6 20.75 Z';

/** A four-pointed spark with a small one beside it, for what grows with spell power. */
export const SPELL_ICON =
    'M11 2 C11.8 8.6 14.4 11.2 21 12 C14.4 12.8 11.8 15.4 11 22 C10.2 15.4 7.6 12.8 1 12 C7.6 11.2 10.2 8.6 11 2 Z ' +
    'M19.5 1.5 C19.8 3.6 20.4 4.2 22.5 4.5 C20.4 4.8 19.8 5.4 19.5 7.5 C19.2 5.4 18.6 4.8 16.5 4.5 C18.6 4.2 19.2 3.6 19.5 1.5 Z';

/** A shield, half of it cut out. */
const ARMOR_ICON =
    'M12 1.5 L20.5 4.5 L20.5 11.5 C20.5 17 17 20.8 12 22.8 C7 20.8 3.5 17 3.5 11.5 L3.5 4.5 Z ' +
    'M12 4.7 L12 19.4 C15.3 17.8 17.5 15.2 17.5 11.5 L17.5 6.6 Z';

/** A blade on its way, with the air behind it. */
const ATTACK_SPEED_ICON =
    'M22.5 1.5 L21.6 7.2 L12.4 16.4 L7.6 11.6 L16.8 2.4 Z M6.2 11.4 L12.6 17.8 L11 19.4 L8.6 17 L4.8 20.8 L3.2 19.2 L7 15.4 L4.6 13 Z ' +
    'M1.5 3 L10.5 3 L8.6 4.9 L1.5 4.9 Z M1.5 7 L6.6 7 L4.7 8.9 L1.5 8.9 Z M21 13.5 L21 22.5 L19.1 22.5 L19.1 15.4 Z M17 17.4 L17 22.5 L15.1 22.5 L15.1 19.3 Z';

/** A stopwatch with a blade for its hand. */
const DAMAGE_PER_SECOND_ICON =
    'M9.4 0.8 L14.6 0.8 L14.6 3 L13.1 3 L13.1 4.3 A9.4 9.4 0 1 1 10.9 4.3 L10.9 3 L9.4 3 Z ' +
    'M12 6.4 A7.2 7.2 0 1 0 12.01 6.4 Z M17.2 8.4 L16.2 11.6 L12.6 15.2 L10.4 13 L14 9.4 Z ' +
    'M9.6 13.8 L11.8 16 L10.6 17.2 L8.4 15 Z';

/** A boot with the wind behind it. */
const MOVEMENT_ICON =
    'M7 2 L14 2 L14 11 L21 14.5 C22.4 15.3 22.5 17 22.5 18 L7 18 Z M7 19.4 L22.5 19.4 L22.5 21.6 L7 21.6 Z ' +
    'M1 6 L5.4 6 L5.4 7.8 L1 7.8 Z M2.4 10 L5.4 10 L5.4 11.8 L2.4 11.8 Z M1 14 L5.4 14 L5.4 15.8 L1 15.8 Z';

/** A twig with three thorns. */
const THORNS_ICON =
    'M3 22.5 L1.5 21 L9.6 12.9 L3.4 9.6 L11.6 10.9 L14 8.5 L12.6 1.5 L16.2 6.3 L20.9 1.6 L22.4 3.1 L16.8 8.7 ' +
    'L22.5 12.6 L15.2 10.3 L12.3 13.2 L13.2 20.4 L10.2 15.3 Z';

/** A tower. */
const FORTITUDE_ICON =
    'M4 2 L7.6 2 L7.6 4.6 L10.2 4.6 L10.2 2 L13.8 2 L13.8 4.6 L16.4 4.6 L16.4 2 L20 2 L20 8.4 L17 11 ' +
    'L17 16.4 L19.4 18.6 L4.6 18.6 L7 16.4 L7 11 L4 8.4 Z M3 19.8 L21 19.8 L21 22.6 L3 22.6 Z';

/** Two chevrons, on their way right. */
const HASTE_ICON =
    'M2 4 L6.5 4 L13 12 L6.5 20 L2 20 L8.5 12 Z M11 4 L15.5 4 L22 12 L15.5 20 L11 20 L17.5 12 Z';

/** A war hammer, head up and to the right, and the blow beside it. */
const MIGHT_ICON =
    'M10.6 5.2 L15.2 0.6 L23.4 8.8 L18.8 13.4 Z M12.4 9.8 L14.2 11.6 L4.4 21.4 L2.6 19.6 Z ' +
    'M1.4 19.2 L4.8 22.6 L3.6 23.6 L0.4 20.4 Z M18.4 16.2 L20.2 16.2 L20.2 21.6 L18.4 21.6 Z ' +
    'M14.2 16.6 L15.6 15.4 L17 19.8 L15.6 20.4 Z M21.8 15.4 L23.2 16.6 L23.4 19 L21.8 18.6 Z';

/** What three claws leave behind. */
const FEROCITY_ICON =
    'M2.5 3 C8 7.5 9.4 14 6 22 C6.4 14.6 5.4 8.6 2.5 3 Z M9 1 C15.6 6.6 17 14.6 12.6 23.4 C13.2 14.8 12.4 7.8 9 1 Z ' +
    'M16.5 3 C22 7.5 23.4 14 20 22 C20.4 14.6 19.4 8.6 16.5 3 Z';

/** A metronome. */
const TEMPO_ICON =
    'M8.4 1.5 L15.6 1.5 L21 22.5 L3 22.5 Z M10.2 3.8 L6.8 17.2 L17.2 17.2 L13.8 3.8 Z ' +
    'M10.9 16.2 L11.6 9.8 L10.4 9.6 L10.8 6.8 L13.8 7.2 L13.4 10.1 L12.9 10 L12.5 16.2 Z';

/** A crosshair. */
const PRECISION_ICON =
    'M12 3.5 A8.5 8.5 0 1 0 12.01 3.5 Z M12 5.9 A6.1 6.1 0 1 1 11.99 5.9 Z M12 9.8 A2.2 2.2 0 1 0 12.01 9.8 Z ' +
    'M10.9 0.4 L13.1 0.4 L13.1 3.4 L10.9 3.4 Z M10.9 20.6 L13.1 20.6 L13.1 23.6 L10.9 23.6 Z ' +
    'M0.4 10.9 L3.4 10.9 L3.4 13.1 L0.4 13.1 Z M20.6 10.9 L23.6 10.9 L23.6 13.1 L20.6 13.1 Z';

const HEART =
    'M12 21.5 C5 16 1.5 12.2 1.5 8 A5.4 5.4 0 0 1 12 5.6 A5.4 5.4 0 0 1 22.5 8 C22.5 12.2 19 16 12 21.5 Z';

/** A heart with a plus cut out. */
const HEALTH_RECOVERY_ICON = `${HEART} M10.8 7.8 L13.2 7.8 L13.2 10.3 L15.7 10.3 L15.7 12.7 L13.2 12.7 L13.2 15.2 L10.8 15.2 L10.8 12.7 L8.3 12.7 L8.3 10.3 L10.8 10.3 Z`;

/** Three gusts of wind that go around something. */
const EVASION_ICON =
    'M1.5 7.3 L13.5 7.3 A3 3 0 1 0 10.8 4.1 L12.6 5 A1.1 1.1 0 1 1 13.5 5.3 L1.5 5.3 Z ' +
    'M1.5 12.5 L18.5 12.5 A3.4 3.4 0 1 0 15.3 8.1 L17.3 8.8 A1.3 1.3 0 1 1 18.5 10.3 L1.5 10.3 Z ' +
    'M4 17.7 L15.5 17.7 A1.4 1.4 0 1 1 14.2 19.7 L12.2 20.5 A3.6 3.6 0 1 0 15.5 15.5 L4 15.5 Z';

/** A small heart in a shell with six sides. */
const BARRIER_ICON =
    'M12 1 L21.5 6.5 L21.5 17.5 L12 23 L2.5 17.5 L2.5 6.5 Z M12 3.8 L4.9 7.9 L4.9 16.1 L12 20.2 L19.1 16.1 L19.1 7.9 Z ' +
    'M12 17 C8.4 14.2 7 12.5 7 10.5 A2.55 2.55 0 0 1 12 9.5 A2.55 2.55 0 0 1 17 10.5 C17 12.5 15.6 14.2 12 17 Z';

/** A shield with an arrow up cut out. */
const RESISTANCE_RECOVERY_ICON =
    'M12 1.5 L20.5 4.5 L20.5 11.5 C20.5 17 17 20.8 12 22.8 C7 20.8 3.5 17 3.5 11.5 L3.5 4.5 Z ' +
    'M12 5.5 L17 11 L13.6 11 L13.6 17.5 L10.4 17.5 L10.4 11 L7 11 Z';

/** A heart, and a plus beside it. */
const HEALING_ICON =
    'M9.5 21 C4 16.4 1 13.2 1 9.6 A4.4 4.4 0 0 1 9.5 7.6 A4.4 4.4 0 0 1 18 9.6 C18 13.2 15 16.4 9.5 21 Z ' +
    'M18.4 1 L20.8 1 L20.8 3.6 L23.4 3.6 L23.4 6 L20.8 6 L20.8 8.6 L18.4 8.6 L18.4 6 L15.8 6 L15.8 3.6 L18.4 3.6 Z';

/** What a point of might, precision, ferocity, haste or Healing Power is worth. */
const POINTS = `At level 1, a point is 1%. Every ${LEVELS_TO_DOUBLE} levels, it takes twice as many for the same.`;

const toPercent = (share: number) => `${Math.round(share * 100)}%`;

const ATTACK_THEME: Theme = { hot: 0xffe2c2, main: 0xffad6a, deep: 0x7a3a10 };
const SPELL_THEME: Theme = { hot: 0xe6ecff, main: 0xa6b6ff, deep: 0x2a3480 };

export const glossary = {
    attackDamage: {
        name: 'Attack Damage',
        description:
            'The damage of your weapon, and all other attack damage you have. Attacks deal a share of it, such as 110%.',
        icon: ATTACK_ICON,
        theme: ATTACK_THEME,
        iconColor: 0xf4f2ea,
    },
    spellPower: {
        name: 'Spell Power',
        description: 'Spells deal a share of it, such as 80%',
        icon: SPELL_ICON,
        theme: SPELL_THEME,
    },
    attackSpeed: {
        name: 'Attack Speed',
        description:
            'How fast your weapon is, and every skill that uses it. While dual-wielding, light attacks go by the weapon in turn, and heavy attacks by the average of both.',
        icon: ATTACK_SPEED_ICON,
        iconColor: 0xaab2d6,
    },
    damagePerSecond: {
        name: 'Damage per Second',
        description:
            'The damage of a weapon times its speed, without affixes or anything else you have. All pellets of a shot count. Spells go by [[Spell Power]] instead.',
        icon: DAMAGE_PER_SECOND_ICON,
        iconColor: 0xe8a99a,
        onlyWhereMarked: true,
    },
    comparing: {
        name: 'Comparing',
        description:
            'What would change in all if you put this on now, together with what comes off for it. DPS is the [[Damage per Second]] of your weapons, which take turns if you hold two. What only counts sometimes says when.',
        onlyWhereMarked: true,
    },
    might: {
        name: 'Might',
        description: `Increases all damage you deal. It adds up with other increases, while [[more]] damage multiplies. ${POINTS}`,
        icon: MIGHT_ICON,
        iconColor: 0xffc27a,
        // It is a word of its own.
        onlyWhereMarked: false,
    },
    precision: {
        name: 'Precision',
        description: `Increases the chance that a hit is a critical hit. ${POINTS}`,
        icon: PRECISION_ICON,
        iconColor: 0xffb3a6,
    },
    ferocity: {
        name: 'Ferocity',
        description: `Makes critical hits deal more. ${POINTS}`,
        icon: FEROCITY_ICON,
        iconColor: 0xff8d7a,
    },
    criticalHit: {
        name: 'Critical Hit',
        description:
            'A hit that deals more than usual. Precision makes them more likely, and ferocity makes them stronger.',
    },
    haste: {
        name: 'Haste',
        description: `Makes all your skills faster to use. ${POINTS}`,
        icon: HASTE_ICON,
        iconColor: 0xf0d9a0,
    },
    tempo: {
        name: 'Tempo',
        description: `Makes cooldowns recover faster. ${POINTS}`,
        icon: TEMPO_ICON,
        iconColor: 0x9fd4ff,
    },
    movementSpeed: {
        name: 'Move Speed',
        description: 'How fast you walk. Most skills slow you down while you use them.',
        icon: MOVEMENT_ICON,
        iconColor: 0x8fe0c0,
    },
    more: {
        name: 'More',
        description:
            'Multiplies, after everything that is only increased has been added up. Two sources multiply each other: 20% more and 20% more come to 44% more.',
        // The word is everywhere.
        onlyWhereMarked: true,
        isPlainWord: true,
    },
    areaOfEffect: {
        name: 'Area of Effect',
        description:
            'How large the area is that your skills cover. Swings get longer and wider, and thrusts mostly longer. Shots in a line do not get longer.',
    },
    ride: {
        name: 'Ride',
        description:
            'Click an ally with a saddle to hop on, and again to hop off. You go wherever they go, and can use all of your skills. Skills that would move you do everything else.',
        onlyWhereMarked: true,
    },
    rider: {
        name: 'Rider',
        description: 'The ally who [[Ride|rides]] on your back',
        onlyWhereMarked: true,
    },
    dodgeRecovery: {
        name: 'Dodge Recovery',
        description: 'Makes the dodge recover faster, on top of tempo',
    },
    stealth: {
        name: 'Stealth',
        description: 'Sleeping monsters let you come that much closer before they wake',
    },
    health: {
        name: 'Health',
        description: 'How much you can take before you fall. It grows with every level.',
        icon: HEART,
        // As it is in its orb.
        theme: { hot: 0xffb08a, main: 0xf4555c, deep: 0x5a0a16 },
        // Nearly every text mentions it.
        onlyWhereMarked: true,
    },
    armor: {
        name: 'Armor',
        description:
            'Takes damage off physical and kinetic hits, a larger share of small ones. It counts before [[Resistance]], which wears down less for it.',
        icon: ARMOR_ICON,
        iconColor: 0xc9d2ea,
    },
    evasion: {
        name: 'Evasion',
        description: `Each [[evasion charge]] takes this much off a hit, which uses as many charges as it needs. With any evasion, you have ${EVASION.charges} charges.`,
        icon: EVASION_ICON,
        // As its charges have, and what is seen of a hit that it takes.
        theme: { hot: 0xeafffa, main: 0x7ce6d4, deep: 0x14504a },
    },
    evasionCharges: {
        name: 'Evasion Charge',
        description: `You regain one every ${EVASION.seconds} s, also in a fight. A hit that you evade completely has no effect at all.`,
        iconColor: 0x7ce6d4,
    },
    evasionRecovery: {
        name: 'Evasion Recovery',
        description: 'You regain [[evasion charges]] that much faster',
        iconColor: 0x7ce6d4,
    },
    evasionThreshold: {
        name: 'Evasion Threshold',
        description:
            'Hits below this use no [[evasion charge]], and evasion takes nothing off them',
        iconColor: 0x7ce6d4,
    },
    resistance: {
        name: 'Resistance',
        description: `Takes its percentage off each hit of its type. It wears down by what it takes, and refills after ${RESISTANCE_PAUSE} s without such a hit.`,
    },
    ally: {
        name: 'Ally',
        description: 'You and every other player. “Another ally” or “another player” is never you.',
    },
    barrier: {
        name: 'Barrier',
        description: `Takes hits before health does. It is generated all the time, and fades by ${BARRIER.fades * 100}% of itself every second, so it settles at the amount on your items.`,
        icon: BARRIER_ICON,
        iconColor: 0x9cc4ff,
    },
    barrierRetention: {
        name: 'Barrier Retention',
        description: 'Your [[Barrier]] settles that much higher, and fades that much more slowly',
        iconColor: 0x9cc4ff,
    },
    naturalHealthRecovery: {
        name: 'Natural Health Recovery',
        description: 'Health restored every second',
        icon: HEALTH_RECOVERY_ICON,
        iconColor: 0xa9e6b4,
    },
    resourceLimit: {
        name: 'Max Tree Sap',
        description: 'How much more Tree Sap you can hold',
    },
    resourceRecovery: {
        name: 'Tree Sap Recovery',
        description: `Tree Sap that you gain every second, on top of the usual ${SAP_PER_SECOND}`,
    },
    physicalStatus: {
        name: 'Bleed Intensity',
        description: '[[Bleeding]] that you cause deals that much more damage',
    },
    fireStatus: {
        name: 'Burn Intensity',
        description: '[[Burning]] that you cause deals that much more damage',
    },
    natureStatus: {
        name: 'Poison Intensity',
        description: '[[Poisoned]] that you cause is that much stronger',
    },
    staticStatus: {
        name: 'Shock Intensity',
        description: '[[Lightning]] that you cause deals that much more damage',
    },
    coldStatus: {
        name: 'Freeze Duration',
        description: 'Enemies that you freeze stay [[Frozen]] that much longer',
    },
    astralStatus: {
        name: 'Starstruck Duration',
        description: 'Enemies that you leave [[Starstruck]] stay so that much longer',
    },
    kineticStatus: {
        name: 'Daze Duration',
        description: 'Enemies that you daze stay [[Dazed]] that much longer',
    },
    vampirism: {
        name: 'Vampirism',
        description: `Restore this share of the damage of your hits as health, up to ${MOST_VAMPIRISM * 100}% of your maximum health a second`,
    },
    openingStrike: {
        name: 'Opening Strike',
        description: 'Your first hit on an enemy',
    },
    healingPower: {
        name: 'Healing Power',
        description: `What you do restores more health, to you and to anyone else. It does nothing for [[Natural Health Recovery]] and [[Barrier]]. ${POINTS}`,
        icon: HEALING_ICON,
        iconColor: 0xa9e6b4,
    },
    thorns: {
        name: 'Thorns',
        description:
            'Whoever hits you in melee takes this much physical damage, every time. Some skills deal a share of it.',
        icon: THORNS_ICON,
        iconColor: 0xb4e07a,
    },
    composure: {
        name: 'Composure',
        description:
            `Resistance to being Airborne, Stunned, Dazed or Frozen, one for each. It takes its percentage off the buildup, and wears down by that. Heavy enemies start with ${COMPOSURE.ofHeavy}%, others with none. Each time it happens to someone, their composure refills and gains ${COMPOSURE.gain}%. ` +
            `After ${COMPOSURE.pause} s without another attempt, it goes back to what it was.`,
    },
    fortitude: {
        name: 'Fortitude',
        description:
            'Your [[Resistance]] and [[Composure]] wear down that much more slowly. Worth nothing without any.',
        icon: FORTITUDE_ICON,
        iconColor: 0xe6c79a,
    },
    naturalResistanceRecovery: {
        name: 'Natural Resistance Recovery',
        description: 'Worn-down [[Resistance|resistances]] refill that much faster',
        icon: RESISTANCE_RECOVERY_ICON,
        iconColor: 0xc6b8f2,
    },
    alignment: {
        name: 'Alignment',
        description:
            'The types your damage is made of: with 30% Fire Alignment, 30% of your damage is fire. Beyond 100% in all, each counts for its share.',
    },
    weakAlignment: {
        name: 'Weak Alignment',
        description:
            'What a weapon deals on its own. Alignment with other types replaces it: with 30% Fire alignment, a sword deals 70% physical, and with 100% none. Alignment with its own type adds to it.',
    },
    status: {
        name: 'Status',
        description:
            'What a damage type leaves on whoever it hits, such as Burning, Chilled or Shocked. Each type counts once.',
    },
    buildUp: {
        name: 'Status Buildup',
        description:
            'How fast your hits build up the status of their type. When a buildup is full, it becomes its status: [[Cuts]] become Bleeding, [[Heat]] Burning, Chilled Frozen, Static Buildup Shocked [[Toxin]] Poisoned and Starstruck Buildup Starstruck, and kinetic hits leave Dazed. Everyone’s hits fill the same buildup.',
        // Static buildup is a status of its own, and the word is everywhere in its text.
        onlyWhereMarked: true,
    },
    lowHealth: {
        name: 'Low Health',
        description: `Below ${words.lowHealth * 100}% of maximum health, unless something of yours says otherwise`,
        isPlainWord: true,
    },
    fullHealth: {
        name: 'Full Health',
        description: 'With no health missing, unless something of yours says otherwise',
        isPlainWord: true,
    },
    stationary: {
        name: 'Stationary',
        description: 'Standing still for at least a second',
        isPlainWord: true,
    },
    hitInMelee: {
        name: 'Hit in Melee',
        description: 'Hit by an enemy who is close to you, whatever they hit you with',
        isPlainWord: true,
    },
    killingBlow: {
        name: 'Killing Blow',
        description: `Killing an enemy. Assists count: one that you hurt within ${ASSIST_SECONDS} s before it died is yours as well, whoever finished it.`,
    },
    presence: {
        name: 'Presence',
        description: `Everyone within ${PRESENCE} m of you is in your presence`,
        isPlainWord: true,
        onlyWhereMarked: true,
    },
    inAGroup: {
        name: 'In a Group',
        description: 'With at least one other player in your [[presence]]',
        isPlainWord: true,
        onlyWhereMarked: true,
    },
    recently: {
        name: 'Recently',
        description: `Within the last ${words.recently} s`,
        isPlainWord: true,
        onlyWhereMarked: true,
    },
    swashbuckling: {
        name: 'Swashbuckling',
        description: 'Fighting with a weapon in one hand, and nothing in the other',
    },
    dualWielding: {
        name: 'Dual-Wielding',
        description:
            'Fighting with a weapon in each hand. [[Light Attack|Light attacks]] take turns with them, and a [[Heavy Attack]] uses both at once.',
    },
    underwater: {
        name: 'Underwater',
        description:
            'You see the world as it looks at the bottom of the sea. Enemies near you can’t breathe there.',
    },
    unarmed: {
        name: 'Unarmed',
        description: 'With no weapon in either hand',
    },
    tier: {
        name: 'Tier',
        description:
            'How high the values of an affix can roll. T1 is the best, and higher item levels unlock better ones.',
        isPlainWord: true,
        onlyWhereMarked: true,
    },
    affixPower: {
        name: 'Affix Power',
        description:
            'Increases the values of other affixes: with +50%, 10 becomes 15. It never affects other Affix Power.',
    },
    interrupting: {
        name: 'Interrupting',
        description: 'Can be used at any moment, and breaks off the skill you are using',
        // Pulling and pushing speak of interrupting enemies.
        onlyWhereMarked: true,
    },
    condition: {
        name: 'Condition',
        description:
            'Whatever hampers or harms someone: Slowed, Withered, Pinned, Immobilized, Airborne, and any harmful [[Status]], such as Burning or Frozen. Each counts once, whoever caused it.',
        // The word is everywhere.
        onlyWhereMarked: true,
    },
    pulled: {
        name: 'Pulled',
        description:
            'Moved to one spot and interrupted. [[Heavy]] enemies move at most half as far, and are not interrupted.',
    },
    knockedBack: {
        name: 'Knocked Back',
        description:
            'Pushed away and interrupted. [[Heavy]] enemies move at most half as far, and are not interrupted.',
    },
    weaponSkill: {
        name: 'Weapon Skill',
        description:
            'A skill that uses the light and heavy attacks of your weapon, so it differs with every weapon',
    },
    lightAttack: {
        name: 'Light Attack',
        description: 'The usual attack of a weapon, quicker and weaker than its [[Heavy Attack]]',
    },
    heavyAttack: {
        name: 'Heavy Attack',
        description: `The strongest attack of a weapon. Some skills end their combo with it, and others are only that. At the end of a combo, it takes about ${Math.round(((HEAVY.windup + HEAVY.recovery) / 2 - 1) * 100)}% longer than the attacks before it, deals ${Math.round((HEAVY.damage - 1) * 100)}% more damage, and differs with every weapon. While dual-wielding, it uses both weapons at once.`,
    },
    heavy: {
        name: 'Heavy',
        description:
            'Pushed and pulled at most half as far, and never interrupted by it. Pushes wear down its stamina instead. Without stamina, it is Broken.',
    },
    lightning: {
        name: 'Lightning',
        description: `Strikes whoever’s Static Buildup fills, for static damage by the spell power of those who filled it. The first strike only deals ${toPercent(STATIC_NUMBERS.zap)}, and leaves them [[Shocked]]. After that, ${toPercent(STATIC_NUMBERS.strike.jumps)} jumps to others nearby, split evenly.`,
    },
} satisfies Record<string, GlossaryEntry>;

type Glossary = typeof glossary;
type WithIcon = {
    [Name in keyof Glossary]: Glossary[Name] extends { icon: string } ? Name : never;
}[keyof Glossary];

/**
 * The stats that a base item can have. Its tooltip shows each with an icon, so only those with one
 * here count, and resistances, which have that of their damage type.
 */
export type BaseStat = (WithIcon & StatName) | `${HarmfulType}Resistance`;

export type BaseStatLine = Readonly<Partial<Record<BaseStat, number>>>;
