import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { Dungeon } from './dungeon.ts';
import type { Inventory } from './inventory.ts';
import type { Rifts } from './rift.ts';
import { HOME } from './rift.ts';
import type { Actor, Vec2, World } from './world.ts';

/** What is remembered about a player who left the game, so that they can go on later. */
export interface Absence {
    kind: string;
    position: Vec2;
    facing: number;
    health: number;
    cooldowns: Actor['cooldowns'];
    buffs: Actor['buffs'];
    /** The dungeon that was open, if any. Their places in it are lost once it is gone. */
    dungeon: Dungeon | undefined;
    isInside: boolean;
    /** Where the portal would have taken them. */
    returnTo: Vec2 | undefined;
    inventory: Inventory | undefined;
    /** Missing in worlds saved before there were levels. */
    experience: number | undefined;
    invulnerable: boolean | undefined;
}

/** Call as a player leaves. The world forgets about them, apart from what this returns. */
export function recordAbsence(
    content: Content,
    world: World,
    actor: Actor,
    rifts: Pick<Rifts, 'isInside' | 'respawnPoint'>,
): Absence {
    const { [actor.id]: returnTo, ...others } = world.returnTo;
    world.returnTo = others;
    const isDead = actor.health <= 0;
    return {
        kind: actor.kind,
        position: isDead ? rifts.respawnPoint(actor) : { ...actor.position },
        facing: actor.facing,
        health: isDead ? getActorDef(content, actor.kind).maxHealth : actor.health,
        cooldowns: { ...actor.cooldowns },
        buffs: actor.buffs,
        dungeon: world.rift?.dungeon,
        isInside: rifts.isInside(actor),
        returnTo,
        inventory: actor.inventory,
        experience: actor.experience,
        invulnerable: actor.invulnerable,
    };
}

/** Lets a new actor go on where someone left. Whoever was in a rift that has closed goes home. */
export function resumeAbsence(
    content: Content,
    world: World,
    actor: Actor,
    absence: Absence,
): void {
    const { position, facing, health, cooldowns, buffs, returnTo, inventory, experience } = absence;
    if (inventory) actor.inventory = inventory;
    const isSameRift = absence.dungeon !== undefined && absence.dungeon === world.rift?.dungeon;
    // Without any, they start where new players do.
    if (experience !== undefined) actor.experience = experience;
    if (absence.invulnerable !== undefined) actor.invulnerable = absence.invulnerable;
    actor.health = health;
    actor.cooldowns = { ...cooldowns };
    actor.buffs = buffs;
    actor.facing = facing;
    const isLost = absence.isInside && !isSameRift;
    actor.position = { ...(isLost ? (content.rift?.arrival ?? HOME) : position) };
    if (isSameRift && returnTo) world.returnTo = { ...world.returnTo, [actor.id]: returnTo };
}
