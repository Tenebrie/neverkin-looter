import type { Content } from '../../sim/content.ts';
import type { Inventory } from '../../sim/inventory.ts';
import type { Host } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import type { EnemyCount } from '../expectedCurve.ts';
import { runBasicFight } from './basicFight.ts';
import { setLevel } from './gearedPlayer.ts';
import { wearBase } from './measureItems.ts';

// What a weapon and an outfit come to with the two basic skills of a class, without any affixes.

const SEEDS = [1, 2, 3];
const SECONDS = 30;

export interface BuildSetup {
    kind: string;
    level: number;
    /** In every hand that it fits. Bare hands, if missing. */
    weapon?: string;
    /** Every piece of what else they wear. Those that their body has no place for are left out. */
    clothes: readonly string[];
}

/** Damage per second by how many enemies there are, or undefined for someone who can't fight like that. */
export async function measureBuild(
    content: Content,
    { kind, level, weapon, clothes }: BuildSetup,
    host: Host,
): Promise<Readonly<Record<EnemyCount, number>> | undefined> {
    const actor = spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
    setLevel(content, actor, level);
    const armed = weapon === undefined ? {} : wearBase(content, actor, {}, weapon, level);
    if (!armed) return undefined;
    const worn = clothes.reduce<Inventory['worn']>(
        (sum, piece) => wearBase(content, actor, sum, piece, level) ?? sum,
        armed,
    );
    const fight = async (enemies: EnemyCount) => {
        let sum = 0;
        for (const seed of SEEDS) {
            const setup = { kind, level, enemies, seed, worn, seconds: SECONDS } as const;
            sum += (await runBasicFight(content, { ...setup, routine: 'both' }, host)).average;
        }
        return sum / SEEDS.length;
    };
    return { 1: await fight(1), 5: await fight(5) };
}
