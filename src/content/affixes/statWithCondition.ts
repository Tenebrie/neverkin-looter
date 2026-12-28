import type { AffixDef, StatName, WearerState } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Stats that only count while something is true about whoever wears them. Each stat is a family, so a winding key keeps the
// stat and turns the condition. Every slot has conditions of one theme: legs and feet go by how one moves, the chest by health, the
// back by what is in the bag, and the belt has health recovery. Weapons and gloves go by the enemy instead, see
// `againstStatus.ts`. Several conditions of a theme are opposites.

const FEET = { feet: 'any', hooves: 'any' } as const;
const LEGS = { legs: 'any' } as const;
const CHEST = { torso: 'any' } as const;
const BACK = { back: 'any' } as const;
const BELT = { waist: 'any' } as const;
type Slots = NonNullable<AffixFamily['rollsOn']>;

type Stat = Extract<
    StatName,
    'might' | 'haste' | 'armor' | 'precision' | 'ferocity' | 'naturalHealthRecovery'
>;

/** What a stat comes to at level 1. More if its condition is rare or dangerous. */
const VALUES: Readonly<Record<Stat, Readonly<Record<'often' | 'rarely', [number, number]>>>> = {
    might: { often: [10, 15], rarely: [25, 35] },
    haste: { often: [8, 12], rarely: [20, 28] },
    armor: { often: [7, 12], rarely: [9, 15] },
    precision: { often: [7, 10], rarely: [16, 24] },
    ferocity: { often: [30, 45], rarely: [75, 105] },
    // In tenths of health per second.
    naturalHealthRecovery: { often: [9, 15], rarely: [15, 25] },
};
const toStat = (stat: Stat, value: number) =>
    stat === 'naturalHealthRecovery' ? value / 10 : value;

/** How long someone has just dodged, in seconds. */
const READIED = 2;
/** The parts of the bag that count as half-full, and as good as empty. */
const [PACKED, EMPTIED] = [0.5, 0.25];

type Condition = {
    text: string;
    holds: (wearer: WearerState) => boolean;
    comes: 'often' | 'rarely';
};

/** In the order in which a winding key goes through them, which is the same for every stat. */
const CONDITIONS = {
    dodged: {
        text: `{stat} for ${READIED} s after dodging`,
        holds: ({ sinceDodge }) => sinceDodge <= READIED,
        comes: 'often',
    },
    moving: {
        text: '{stat} while moving',
        holds: ({ isMoving }) => isMoving,
        comes: 'often',
    },
    stationary: {
        text: '{stat} while [[stationary]]',
        holds: ({ isStationary }) => isStationary,
        comes: 'often',
    },
    low: {
        text: '{stat} while on [[low health]]',
        holds: ({ isOnLowHealth }) => isOnLowHealth,
        comes: 'rarely',
    },
    full: {
        text: '{stat} while on [[full health]]',
        holds: ({ isOnFullHealth }) => isOnFullHealth,
        comes: 'often',
    },
    packed: {
        text: '{stat} while your bag is at least half-full',
        holds: ({ bagFilled }) => bagFilled >= PACKED,
        comes: 'often',
    },
    emptied: {
        text: '{stat} while your bag is less than a quarter full',
        holds: ({ bagFilled }) => bagFilled < EMPTIED,
        comes: 'often',
    },
} as const satisfies Record<string, Condition>;

/** Stats that only do something for a hit. After a dodge they count for the skills used then, however late those land. */
const OF_HITS: readonly Stat[] = ['might', 'precision', 'ferocity'];

type Named = readonly [id: string, name: string, on: Slots];

/** By stat and condition. Items keep the ids, whatever becomes of the names. */
const NAMES: Readonly<Record<Stat, Readonly<Partial<Record<keyof typeof CONDITIONS, Named>>>>> = {
    might: {
        dodged: ['ofTheSidestep', 'of the Sidestep', LEGS],
        moving: ['ofTheRunningStart', 'of the Running Start', LEGS],
        stationary: ['ofTheLighthouse', 'of the Lighthouse', LEGS],
        low: ['ofTheCorneredRat', 'of the Cornered Rat', CHEST],
        full: ['ofTheEarlyBird', 'of the Early Bird', CHEST],
        packed: ['ofTheOptimist', 'of the Optimist', BACK],
        emptied: ['ofTravellingLight', 'of Travelling Light', BACK],
    },
    ferocity: {
        dodged: ['ofTheBananaPeel', 'of the Banana Peel', LEGS],
        moving: ['ofTheRunawayTrolley', 'of the Runaway Trolley', LEGS],
        stationary: ['ofTheMousetrap', 'of the Mousetrap', LEGS],
    },
    precision: {
        dodged: ['ofThePirouette', 'of the Pirouette', FEET],
        moving: ['ofThePaperRound', 'of the Paper Round', FEET],
        stationary: ['ofTheHeron', 'of the Heron', FEET],
    },
    haste: {
        dodged: ['ofTheGetaway', 'of the Getaway', FEET],
        moving: ['ofTheLastTrain', 'of the Last Train', FEET],
        stationary: ['ofTheBarista', 'of the Barista', FEET],
        low: ['ofNerve', 'of Nerve', CHEST],
        full: ['ofMorningCoffee', 'of Morning Coffee', CHEST],
        packed: ['ofExpressDelivery', 'of Express Delivery', BACK],
        emptied: ['ofTheDayTrip', 'of the Day Trip', BACK],
    },
    armor: {
        dodged: ['ofTheNearMiss', 'of the Near Miss', { ...LEGS, ...FEET }],
        moving: ['ofTheMovingTarget', 'of the Moving Target', { ...LEGS, ...FEET }],
        stationary: ['ofPlanting', 'of Planting', { ...LEGS, ...FEET }],
        low: ['ofTheLastStand', 'of the Last Stand', CHEST],
        full: ['ofCleanSheets', 'of Clean Sheets', CHEST],
        packed: ['ofThePackMule', 'of the Pack Mule', BACK],
        emptied: ['ofEmptyPockets', 'of Empty Pockets', BACK],
    },
    naturalHealthRecovery: {
        moving: ['ofTheMorningWalk', 'of the Morning Walk', BELT],
        stationary: ['ofTheParkBench', 'of the Park Bench', BELT],
        low: ['ofTheSecondWind', 'of the Second Wind', BELT],
    },
};

const conditions: readonly (readonly [keyof typeof CONDITIONS, Condition])[] = (
    Object.keys(CONDITIONS) as (keyof typeof CONDITIONS)[]
).map((key) => [key, CONDITIONS[key]]);

/** All of them, by their ids. */
export const statsWithCondition: Readonly<Record<string, AffixDef>> = Object.fromEntries(
    (Object.keys(NAMES) as Stat[]).flatMap((stat) =>
        conditions.flatMap(([key, { text, holds, comes }]) => {
            const named = NAMES[stat][key];
            if (!named) return [];
            const [id, name, rollsOn] = named;
            const [min, max] = VALUES[stat][comes];
            const stats = (value: number) => ({ [stat]: toStat(stat, value) });
            const isOfHits = key === 'dodged' && OF_HITS.includes(stat);
            const def = defineAffix({
                ...{ name, kind: 'suffix', family: `${stat}While`, rollsOn, grows: true },
                tiers: [{ level: 1, min, max }],
                ...(isOfHits
                    ? { afterDodge: { text, seconds: READIED, stats } }
                    : { when: { text, holds, stats } }),
            });
            return [[id, def] as const];
        }),
    ),
);
