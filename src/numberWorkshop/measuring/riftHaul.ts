import { openFor } from '../../sim/affixes.ts';
import type { Content } from '../../sim/content.ts';
import { canEverWear, getActorDef, isPlayer } from '../../sim/content.ts';
import { getWorth } from '../../sim/experience.ts';
import type { Item } from '../../sim/items.ts';
import type { Queued } from '../../sim/lootQueue.ts';
import type { LootRank, UnitPart } from '../../sim/monsterDrops.ts';
import { getLootRank, rollLoot } from '../../sim/monsterDrops.ts';
import type { Rng } from '../../sim/rng.ts';
import type { Host } from '../../sim/simulation.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { getUnitShare } from '../../sim/units.ts';
import type { ActorIdentity } from '../../sim/world.ts';
import { createWorld, populateRoom, spawnActor } from '../../sim/world.ts';

/** Everything in one rift that drops something or gives experience. Plain data. */
export interface RiftSurvey {
    monsters: number;
    experience: number;
    drops: readonly { rank: LootRank; part: UnitPart }[];
}

const CHEST = 'sideChest';

/** Opens a rift as players do, and looks at who lives in it and which chests there are. */
export async function surveyRift(
    content: Content,
    level: number,
    seed: number,
    host: Host,
): Promise<RiftSurvey> {
    const stone = content.room.entities?.find(({ kind }) => kind === 'riftstone');
    const { loot, levels } = content;
    if (!stone || !loot || !levels) throw new Error('Content has no rifts');
    const world = createWorld(seed);
    world.completedRiftLevel = level;
    populateRoom(world, content);
    const { x, y } = stone.position;
    const player = spawnActor(world, content, 'player', { x, y: y + 2 });
    const still = { x: 0, y: 0 };
    const simulation = createSimulation(content, world, host);
    const input = { move: still, aim: still, interact: true, choice: level } as const;
    await simulation.step(new Map([[player.id, input]]));
    if (world.rift?.level !== level) throw new Error(`No rift of level ${level}`);

    const dwellers = world.actors.filter(
        (actor) =>
            !isPlayer(content, actor) &&
            actor.asleep &&
            getActorDef(content, actor).team === 'monsters',
    );
    const seen = new Set<number>();
    const drops = dwellers.map((actor) => {
        const isLast = actor.unit === undefined || !seen.has(actor.unit.id);
        if (actor.unit) seen.add(actor.unit.id);
        return {
            rank: getLootRank(content, loot, actor.kind, actor.buffs),
            part: { share: getUnitShare(actor), isLast },
        };
    });
    const chest = loot.ranks[CHEST];
    const entities = [...world.actors, ...world.plainEntities];
    const chests = entities.filter(({ kind }) => kind === CHEST);
    if (!chest) throw new Error(`Unknown loot rank: ${CHEST}`);
    return {
        monsters: dwellers.length,
        experience: dwellers.reduce(
            (sum, actor) => sum + getWorth(content, levels, actor, actor.buffs),
            0,
        ),
        drops: [...drops, ...chests.map(() => ({ rank: chest, part: { share: 1, isLast: true } }))],
    };
}

/** What a player who is there alone finds in all of a rift. What comes from their queue is gone from it. */
export function rollHaul(
    content: Content,
    { drops }: RiftSurvey,
    level: number,
    who: ActorIdentity & Queued,
    rng: Rng,
): Omit<Item, 'id'>[] {
    const { loot } = content;
    if (!loot) return [];
    const opened = openFor(content, who.kind);
    return drops.flatMap(({ rank, part }) =>
        rollLoot(
            ...([opened, loot, rank, level, rng, part] as const),
            (def) => canEverWear(content, who, def),
            who,
        ),
    );
}
