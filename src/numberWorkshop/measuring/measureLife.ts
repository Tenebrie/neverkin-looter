import { getMaxHealth } from '../../sim/actorStats.ts';
import type { Content } from '../../sim/content.ts';
import { createRng, getNextFloat } from '../../sim/rng.ts';
import type { Host } from '../../sim/simulation.ts';
import type { StatName } from '../../sim/stats.ts';
import { getAttackDamage, getStats, getWeaponSpeed } from '../../sim/stats.ts';
import type { Actor } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import type { Build, EnemyCount } from '../expectedCurve.ts';
import { getLevelAfter } from '../../content/levelPace.ts';
import type { FightDamage, GearStat } from '../measurements.ts';
import { runBasicFight } from './basicFight.ts';
import { getSecondsToDie, setLevel, takeNewBases, wearBest } from './gearedPlayer.ts';
import type { RiftSurvey } from './riftHaul.ts';
import { rollHaul } from './riftHaul.ts';

// One player from their first rift on, who levels up as fast as they should, clears rifts of their own level
// and wears the best of what drops there.

/** The levels to measure at: all at first, and then those just before and after new bases of weapons. */
export const LEVELS = [1, 2, 3, 4, 5, 6, 8, 10, 11, 15, 16, 20, 21, 30, 31, 40, 41, 50] as const;
export const HIGHEST_LEVEL = LEVELS.at(-1)!;

const FIGHT_SECONDS = 40;

export interface LifeSetup {
    kind: string;
    build: Build;
    seed: number;
    /** Whether they also show what they deal at each level, which takes the longest. */
    fights: boolean;
}

type GearStats = Partial<Record<GearStat, number>>;

export interface LifeAtLevel {
    level: number;
    stats: GearStats;
    perRift: GearStats;
    worn: number;
    secondsToDie: number;
    damage?: Record<EnemyCount, FightDamage<number>>;
}

/** Everything that isn't 0. */
function readStats(content: Content, actor: Actor): GearStats {
    const all = Object.entries(getStats(content, actor)) as [StatName, number][];
    return {
        ...Object.fromEntries(all.filter(([, value]) => value !== 0)),
        maxHealth: getMaxHealth(content, actor),
        attackWithWeapon: getAttackDamage(content, actor),
        weaponSpeedNow: getWeaponSpeed(content, actor),
    };
}

function subtract(after: GearStats, before: GearStats): GearStats {
    const names = [...new Set([...Object.keys(after), ...Object.keys(before)])] as GearStat[];
    return Object.fromEntries(
        names.map((name) => [name, (after[name] ?? 0) - (before[name] ?? 0)]),
    );
}

/** The mean of each stat, where one that is missing is 0. */
export function averageStats(all: readonly GearStats[]): GearStats {
    const names = [...new Set(all.flatMap((stats) => Object.keys(stats)))] as GearStat[];
    const mean = (name: GearStat) =>
        all.reduce((sum, stats) => sum + (stats[name] ?? 0), 0) / all.length;
    return Object.fromEntries(names.map((name) => [name, mean(name)]));
}

export async function measureLife(
    content: Content,
    { kind, build, seed, fights }: LifeSetup,
    /** Rifts of each level from the first on. Above the last, they are like its. */
    surveys: readonly (readonly RiftSurvey[])[],
    host: Host,
): Promise<LifeAtLevel[]> {
    const world = createWorld(seed);
    const actor = spawnActor(world, content, kind, { x: 0, y: 0 });
    const rng = createRng(seed + 1);
    const lived: LifeAtLevel[] = [];
    let rifts = 0;
    for (let level = 1; level <= HIGHEST_LEVEL; level++) {
        setLevel(content, actor, level);
        takeNewBases(content, actor, level, build, () => world.nextId++);
        const stats = readStats(content, actor);
        const worn = actor.inventory?.worn ?? {};
        const secondsToDie = getSecondsToDie(content, actor, level);
        const bumps: GearStats[] = [];
        let wornNew = 0;
        for (; getLevelAfter(rifts) === level; rifts++) {
            const before = readStats(content, actor);
            const known = surveys[Math.min(level, surveys.length) - 1] ?? [];
            const rift = known[Math.floor(getNextFloat(rng) * known.length)];
            if (!rift) throw new Error(`No rift of level ${level} to clear`);
            const found = rollHaul(content, rift, level, actor, rng);
            const items = found.map((item) => ({ ...item, id: world.nextId++ }));
            wornNew += wearBest(content, actor, items, level, build);
            bumps.push(subtract(readStats(content, actor), before));
        }
        if (!(LEVELS as readonly number[]).includes(level)) continue;
        const fight = (enemies: EnemyCount) => {
            const setup = {
                kind,
                level,
                enemies,
                routine: 'both',
                seconds: FIGHT_SECONDS,
            } as const;
            return runBasicFight(content, { ...setup, seed: seed * 100 + level, worn }, host);
        };
        lived.push({
            ...{ level, stats, secondsToDie, perRift: averageStats(bumps) },
            worn: wornNew / bumps.length,
            ...(fights && { damage: { 1: await fight(1), 5: await fight(5) } }),
        });
    }
    return lived;
}
