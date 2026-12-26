import type { Rarity } from '../sim/affixes.ts';
import type { StatName } from '../sim/stats.ts';
import type { Build, EnemyCount } from './expectedCurve.ts';

// What `npm run numbers` measures and writes to `measured.json`, for the number workshop to show.

/** What many simulated players or fights came to: the typical one, and where all but the outer tenths are. */
export interface Spread {
    low: number;
    typical: number;
    high: number;
    /** The luckiest of all. */
    most: number;
}

/** Damage per second in one fight of builders and spenders. */
export interface FightDamage<Value = Spread> {
    /** Over whole rounds of filling and emptying the resource. */
    average: Value;
    /** The best stretch of so many seconds, starting with a full resource. */
    bestSecond: Value;
    bestFive: Value;
}

export interface PlayerAtLevel {
    level: number;
    /** By how many enemies stand there. */
    damage: Readonly<Record<EnemyCount, FightDamage>>;
    /** How long they stand in front of an ideal mob of this level, without healing. */
    secondsToDie: Spread;
}

/** What someone's gear comes to around the rifts of a level. */
export interface GearAtLevel {
    level: number;
    /** When they reach the level. What is only counted in fights, such as armor against burning enemies, is halved. */
    stats: Readonly<Partial<Record<GearStat, number>>>;
    /** What one rift of this level adds, on average. */
    perRift: Readonly<Partial<Record<GearStat, number>>>;
    /** How many of the items from one rift they put on. */
    worn: number;
}

/** A stat, or what it comes to with the weapon in hand. */
export type GearStat = StatName | 'maxHealth' | 'attackWithWeapon' | 'weaponSpeedNow';

export interface MeasuredPlayer {
    kind: string;
    build: Build;
    levels: readonly PlayerAtLevel[];
    gear: readonly GearAtLevel[];
}

/** One class at level 1, with what it starts with. */
export interface MeasuredStart {
    kind: string;
    /** The skills on the two buttons. */
    builder: string;
    spender: string;
    /** The share of the time that goes into filling the resource. */
    building: number;
    damage: Readonly<
        Record<EnemyCount, { builder: number; spender: number; both: FightDamage<number> }>
    >;
    secondsToDie: number;
}

export interface MeasuredRift {
    level: number;
    monsters: number;
    experience: number;
    /** How many items one player finds, by rarity. */
    items: Readonly<Record<Rarity, number>>;
    /** Of those, how many are uniques. */
    uniques: number;
    mementos: number;
}

/** A monster next to the ideal mob, at level 1. */
export interface MeasuredMonster {
    kind: string;
    /** How many make a unit, on average. */
    unit: number;
    health: number;
    damagePerSecond: number;
}

/** How much more someone deals to one enemy and to five, and how much longer they last, as shares. */
export type AffixGain = Readonly<Record<EnemyCount | 'survival', number>>;

export interface MeasuredAffix {
    id: string;
    name: string;
    /** A middling roll, which is what was tried. */
    value: number;
    /** What one of it adds to the same player in the same fight, by what they want. */
    gains: Readonly<Partial<Record<Build, AffixGain>>>;
    /** The share of all players who wear it. */
    wornBy: number;
    /** How much more those who wear it deal than those who don't. Missing if everyone does, or nobody. */
    havingIt?: Readonly<Record<EnemyCount, number>>;
}

/** When something was measured, and of which commit. `changed` if files of the game were different from it. */
export interface MeasuredAt {
    on: string;
    commit: string;
    changed: boolean;
}

/** What `npm run numbers -- --affixes` measures and writes to `measuredAffixes.json`. */
export interface AffixMeasurements {
    measured: MeasuredAt;
    /** The level of the players, how many there were, and how many of them tried every affix. */
    level: number;
    lives: number;
    trying: number;
    affixes: readonly MeasuredAffix[];
}

export interface Measurements {
    measured: MeasuredAt;
    /** How many simulated players of each kind there were, and how many of them fought. */
    lives: { geared: number; fighting: number };
    /** How far the game goes today. Beyond that, it is measured as if its rules went on. */
    today: { riftLevel: number; playerLevel: number; thresholds: readonly number[] };
    starts: readonly MeasuredStart[];
    players: readonly MeasuredPlayer[];
    rifts: readonly MeasuredRift[];
    monsters: readonly MeasuredMonster[];
    /** Affixes that count for nothing here, as they only do something when something happens. */
    notCounted: readonly string[];
}
