import type { Kept } from './actorFields.ts';
import { pickKept } from './actorFields.ts';
import { getMaxHealth } from './actorStats.ts';
import type { Content } from './content.ts';
import type { Dungeon } from './dungeon.ts';
import { growItems } from './grownItems.ts';
import type { Rifts } from './rift.ts';
import { HOME } from './rift.ts';
import type { Actor, Vec2, World } from './world.ts';

/** What is remembered about a player who left the game, so that they can go on later. */
export interface Absence {
    /** For whoever comes back to the same world, where drops and buffs still go by it. */
    id: number;
    kept: Kept<'leaving'>;
    position: Vec2;
    /** Missing if they were dead, who come back with all of it. */
    health: number | undefined;
    /** The dungeon that was open, if any. Their places in it are lost once it is gone. */
    dungeon: Dungeon | undefined;
    isInside: boolean;
    /** Where the portal would have taken them. */
    returnTo: Vec2 | undefined;
}

/** Call as a player leaves. The world forgets about them, apart from what this returns. */
export function recordAbsence(
    world: World,
    actor: Actor,
    rifts: Pick<Rifts, 'isInside' | 'respawnPoint'>,
): Absence {
    const { [actor.id]: returnTo, ...others } = world.returnTo;
    world.returnTo = others;
    const isDead = actor.health <= 0;
    return {
        id: actor.id,
        kept: pickKept(actor, 'leaving'),
        position: isDead ? rifts.respawnPoint(actor) : { ...actor.position },
        health: isDead ? undefined : actor.health,
        dungeon: world.rift?.dungeon,
        isInside: rifts.isInside(actor),
        returnTo,
    };
}

/** Lets a new actor go on where someone left. Whoever was in a rift that has closed goes home. */
export function resumeAbsence(
    content: Content,
    world: World,
    actor: Actor,
    { kept, position, health, dungeon, isInside, returnTo }: Absence,
): void {
    // What they had none of stays as new players have it, such as experience in worlds saved before
    // there were levels.
    Object.assign(actor, kept);
    growItems(content, actor, () => world.nextId++);
    // But only someone new gets what is in the queue of new players.
    actor.lootQueue = kept.lootQueue ?? [];
    // Last, as what they wear, their level and their buffs add to it.
    actor.health = health ?? getMaxHealth(content, actor);
    const isSameRift = dungeon !== undefined && dungeon === world.rift?.dungeon;
    const isLost = isInside && !isSameRift;
    actor.position = { ...(isLost ? (content.rift?.arrival ?? HOME) : position) };
    if (isSameRift && returnTo) world.returnTo = { ...world.returnTo, [actor.id]: returnTo };
}
