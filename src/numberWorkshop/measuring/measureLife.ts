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
import type { GearStat } from '../measurements.ts';
import type { FightResult } from './basicFight.ts';
import { runBasicFight } from './basicFight.ts';
import { getSecondsToDie, setLevel, takeNewBases, wearBest } from './gearedPlayer.ts';
import type { RiftSurvey } from './riftHaul.ts';
import { rollHaul } from './riftHaul.ts';

// One player from their first rift on, who levels up as fast as they should, clears rifts of their own level
// and wears the best of what drops there.

/** The levels to measure at: all at first, and then those just before and after new bases of weapons. */
export const LEVELS = [
    1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 15, 16, 20, 21, 30, 31, 40, 41, 50,
] as const;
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
    /** Missing where one rift led past the level. */
    worn?: number;
    secondsToDie: number;
    damage?: Record<EnemyCount, FightResult>;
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

type Surveys = readonly (readonly RiftSurvey[])[];

/**
 * Someone who begins with their first rift. `surveys` are rifts of each level from the first on, and above
 * the last they are like its.
 */
export function startLife(
    content: Content,
    { kind, build, seed }: Pick<LifeSetup, 'kind' | 'build' | 'seed'>,
    surveys: Surveys,
) {
    const world = createWorld(seed);
    const actor = spawnActor(world, content, kind, { x: 0, y: 0 });
    const rng = createRng(seed + 1);
    let rifts = 0;
    return {
        actor,
        reach(level: number) {
            setLevel(content, actor, level);
            takeNewBases(content, actor, level, build, () => world.nextId++);
        },
        /** Clears the rifts that it takes to leave a level. Says how many items were worth wearing after each. */
        clearLevel(level: number, onCleared: (wornNew: number) => void = () => {}) {
            for (; getLevelAfter(rifts) === level; rifts++) {
                const known = surveys[Math.min(level, surveys.length) - 1] ?? [];
                const rift = known[Math.floor(getNextFloat(rng) * known.length)];
                if (!rift) throw new Error(`No rift of level ${level} to clear`);
                const found = rollHaul(content, rift, level, actor, rng);
                const items = found.map((item) => ({ ...item, id: world.nextId++ }));
                onCleared(wearBest(content, actor, items, level, build));
            }
        },
    };
}

export async function measureLife(
    content: Content,
    setup: LifeSetup,
    surveys: Surveys,
    host: Host,
): Promise<LifeAtLevel[]> {
    const { kind, seed, fights } = setup;
    const life = startLife(content, setup, surveys);
    const { actor } = life;
    const lived: LifeAtLevel[] = [];
    for (let level = 1; level <= HIGHEST_LEVEL; level++) {
        life.reach(level);
        const stats = readStats(content, actor);
        const worn = actor.inventory?.worn ?? {};
        const secondsToDie = getSecondsToDie(content, actor, level);
        const bumps: GearStats[] = [];
        let wornNew = 0;
        let before = stats;
        life.clearLevel(level, (count) => {
            const after = readStats(content, actor);
            bumps.push(subtract(after, before));
            before = after;
            wornNew += count;
        });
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
            ...(bumps.length > 0 && { worn: wornNew / bumps.length }),
            ...(fights && { damage: { 1: await fight(1), 5: await fight(5) } }),
        });
    }
    return lived;
}
