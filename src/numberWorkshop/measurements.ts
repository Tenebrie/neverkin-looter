import type { Rarity } from '../sim/affixes.ts';
import type { Inventory } from '../sim/inventory.ts';
import type { SkillName } from '../sim/names.ts';
import type { StatName } from '../sim/stats.ts';
import type { DamageBySource, DamageGroup } from './damageSources.ts';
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
    /** The same on average, by where it came from. */
    sources: Readonly<Record<EnemyCount, DamageBySource>>;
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
    /** How many of the items from one rift they put on. Missing where they are past the level before a rift is over. */
    worn?: number;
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
    builder: SkillName;
    spender: SkillName;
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
export type Gain = Readonly<Record<EnemyCount | 'survival', number>>;

export interface MeasuredAffix {
    id: string;
    name: string;
    /** A middling roll, which is what was tried. */
    value: number;
    /** What one of it adds to the same player in the same fight, by what they want. */
    gains: Readonly<Partial<Record<Build, Gain>>>;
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

/** A base in what it is worn for, such as weapons or boots, next to the average of all that they could wear there. */
export interface MeasuredItem {
    kind: string;
    /** What it is worn as, see `getItemPlace`. */
    place: string;
    /** By class and what they want. Those who can't wear it are missing. */
    gains: Readonly<Partial<Record<string, Partial<Record<Build, Gain>>>>>;
    /** The share of those who could wear it who do. */
    wornBy: number;
    havingIt?: Readonly<Record<EnemyCount, number>>;
}

/** One way to arm oneself: one weapon alone, or two. */
export interface MeasuredArms {
    kind: string;
    build: Build;
    /** Two of the same are listed twice. */
    weapons: readonly string[];
    /** Next to the one in the middle of all ways. Missing for those that nobody tried, such as with a unique. */
    gain?: Gain;
    /** The share of players of that class who want the same who ended up with it. */
    heldBy: number;
    havingIt?: Readonly<Record<EnemyCount, number>>;
}

/** One simulated player with everything that they wear. */
export interface MeasuredBuild {
    kind: string;
    build: Build;
    /** Which place they came in among those like them, 1 being the best. The worst of them is always there. */
    ranks: Readonly<Record<EnemyCount, number>>;
    damage: Readonly<Record<EnemyCount, number>>;
    secondsToDie: number;
    skills: readonly SkillName[];
    worn: Inventory['worn'];
}

/** What everything adds that players wear in one place, next to nothing there. */
export interface MeasuredPlace {
    place: string;
    gains: Readonly<Partial<Record<Build, Gain>>>;
}

/** How much of all damage is of one type, with the status that it leaves. */
export interface MeasuredType {
    group: DamageGroup;
    /** The mean of the share that it is of what each player deals, by how many enemies stand there. */
    share: Readonly<Record<EnemyCount, number>>;
    /** The share of players for whom it is at least a tenth of what they deal to one enemy. */
    usedBy: number;
    /** How much more those deal than others of their class who want the same. */
    havingIt?: Readonly<Record<EnemyCount, number>>;
}

/** What `npm run numbers -- --gear` measures and writes to `measuredGear.json`. */
export interface GearMeasurements {
    measured: MeasuredAt;
    /** The level of the players, how many there were, and how many of them tried everything. */
    level: number;
    lives: number;
    trying: number;
    affixes: readonly MeasuredAffix[];
    items: readonly MeasuredItem[];
    places: readonly MeasuredPlace[];
    arms: readonly MeasuredArms[];
    builds: readonly MeasuredBuild[];
    types: readonly MeasuredType[];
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
