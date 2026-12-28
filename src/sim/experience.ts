import { getMaxHealth } from './actorStats.ts';
import type { Content } from './content.ts';
import { getActorDef, isPlayer } from './content.ts';
import { isInside } from './dungeon.ts';
import type { SimEvent } from './events.ts';
import { growItems } from './grownItems.ts';
import type { LevelTable } from './levels.ts';
import { getExperienceAt, getExperienceFactor, getHighestLevel, getLevel } from './levels.ts';
import { getUnitShare } from './units.ts';
import type { Actor, ActorIdentity, World } from './world.ts';

/** The experience that a monster gives with these buffs: its share of what its unit is worth. */
export function getWorth(
    content: Content,
    { worth: { ordinary, ranks } }: LevelTable,
    actor: ActorIdentity & Pick<Actor, 'unit' | 'summoned'>,
    buffs: Actor['buffs'],
): number {
    if (actor.summoned) return 0;
    const given = [
        getActorDef(content, actor).loot,
        ...Object.keys(buffs).map((buff) => content.buffs?.[buff]?.loot),
    ];
    const known = given.flatMap((name) => (name === undefined ? [] : (ranks[name] ?? [])));
    return (known.length > 0 ? Math.max(...known) : ordinary) * getUnitShare(actor);
}

/**
 * Gives experience for monsters that die in the rift: all of it to every player there, whoever
 * killed them, also to the dead. How far each of them is from the level of the rift makes it more or less.
 */
export function createExperience(content: Content, world: World, emit: (event: SimEvent) => void) {
    const gain = (player: Actor, levels: LevelTable, amount: number) => {
        const from = getLevel(content, player);
        const had = player.experience ?? 0;
        // Whoever has more, from a version of the game with more levels, keeps it.
        const most = Math.max(had, getExperienceAt(levels, getHighestLevel(levels)));
        player.experience = Math.max(0, Math.min(most, had + amount));
        const level = getLevel(content, player);
        // Before their health, which it may add to.
        if (level !== from) growItems(content, player, () => world.nextId++);
        if (level < from) player.health = Math.min(player.health, getMaxHealth(content, player));
        if (level <= from) return;
        // The dead get up in their own time, and then with full health as well.
        if (player.health > 0) player.health = getMaxHealth(content, player);
        const { id, position } = player;
        emit({ type: 'levelUp', actor: id, from, level, position: { ...position } });
    };
    return {
        /** Gives a player experience, wherever they are, or takes it if the amount is negative. */
        give(player: Actor, amount: number): void {
            if (content.levels) gain(player, content.levels, amount);
        },
        /** Call when an actor dies, with the buffs it had. */
        died(actor: Actor, had: Actor['buffs']): void {
            const { levels } = content;
            const { rift } = world;
            if (!levels || !rift || !isInside(rift.dungeon, actor.position)) return;
            if (getActorDef(content, actor).team !== 'monsters') return;
            const amount = getWorth(content, levels, actor, had);
            if (amount <= 0) return;
            for (const player of world.actors) {
                if (!isPlayer(content, player)) continue;
                if (!isInside(rift.dungeon, player.position)) continue;
                const level = getLevel(content, player);
                gain(player, levels, amount * getExperienceFactor(levels, rift.level ?? 1, level));
            }
        },
    };
}

export type Experience = ReturnType<typeof createExperience>;
