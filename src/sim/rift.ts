import { getMaxHealth } from './actorStats.ts';
import type { Combat } from './combat.ts';
import { toTicks } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { Dungeon } from './dungeon.ts';
import { isInside } from './dungeon.ts';
import type { SimEvent } from './events.ts';
import type { PlacedObject } from './objects.ts';
import { findObjectInReach } from './objects.ts';
import type { Rng } from './rng.ts';
import type { Actor, Traits, Vec2, World } from './world.ts';
import { spawnActor } from './world.ts';

/** The one open dungeon. Never changed, only replaced, so it is easy to tell when to send it. */
export interface Rift {
    readonly dungeon: Dungeon;
    /** Everything in the dungeon, and what the rift adds to the town. */
    readonly objects: readonly PlacedObject[];
    /** The tick at which it was opened. */
    readonly openedAt: number;
    /** The tick at which its boss died. */
    readonly completedAt?: number;
    /** The tick at which it closes, if someone has asked for that. */
    readonly closesAt?: number;
}

export type PlacedMonster = PlacedObject & Traits;

/** A freshly generated rift. */
export interface RiftPlan {
    dungeon: Dungeon;
    objects: PlacedObject[];
    monsters: PlacedMonster[];
    boss: PlacedMonster;
}

export interface RiftDef {
    /** `players` is how many there are, so that it can be harder for more of them. */
    generate: (rng: Rng, players: number) => RiftPlan;
    /** Stands in the town while the rift is open. */
    portal: PlacedObject;
    /** Where players arrive in the town. */
    arrival: Vec2;
    /** The kind of object that appears where the boss lived, once it is dead. */
    exit: string;
    /** What everyone is told once the boss is dead. */
    victory?: string;
    /** Seconds that players inside have left when someone closes it. */
    closeDelay: number;
}

/** What is remembered about a player who left the game. */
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
}

const HOME: Readonly<Vec2> = { x: 0, y: 0 };

/** Opens and closes the rift, and moves players in and out of it. */
export function createRifts(
    content: Content,
    world: World,
    combat: Pick<Combat, 'forget' | 'heal'>,
    emit: (event: SimEvent) => void,
    removeActor: (id: number) => void,
) {
    let boss: { actor: Actor; home: Vec2 } | undefined;
    /** What each player is standing in, so a portal only takes those who walk into it. */
    const touching = new Map<number, string>();

    const isPlayer = ({ kind }: Actor) => getActorDef(content, kind).team === 'players';
    const isInRift = ({ position }: Actor) =>
        world.rift !== null && isInside(world.rift.dungeon, position);
    const insiders = () => world.actors.filter((actor) => isPlayer(actor) && isInRift(actor));

    const touched = ({ position }: Actor) => {
        const object = findObjectInReach(content, world.rift, position, ({ touch }) =>
            Boolean(touch),
        );
        return (
            object && { object, key: `${object.kind} ${object.position.x} ${object.position.y}` }
        );
    };
    /** Objects that appear around players, or that players appear in, don't count as walked into. */
    const getUsedTo = (actor: Actor) => {
        const key = touched(actor)?.key;
        if (key === undefined) touching.delete(actor.id);
        else touching.set(actor.id, key);
    };

    const travel = (actor: Actor, to: Vec2) => {
        const from = { ...actor.position };
        // Whatever was about to hit them is far away now.
        combat.forget(actor.id);
        actor.position = { ...to };
        actor.velocity = { x: 0, y: 0 };
        getUsedTo(actor);
        emit({ type: 'travel', actor: actor.id, from, to: { ...to } });
    };

    const open = () => {
        if (world.rift || !content.rift) return;
        const { generate, portal } = content.rift;
        const plan = generate(world.rng, world.actors.filter(isPlayer).length);
        const place = (monster: PlacedMonster) => {
            const { kind, position } = monster;
            const actor = spawnActor(world, content, kind, position, monster);
            actor.asleep = true;
            return actor;
        };
        plan.monsters.forEach(place);
        const actor = place(plan.boss);
        boss = { actor, home: { ...plan.boss.position } };
        world.rift = {
            dungeon: plan.dungeon,
            objects: [...plan.objects, portal],
            openedAt: world.tick,
        };
    };

    const collapse = () => {
        const { rift } = world;
        if (!rift) return;
        for (const actor of insiders()) travel(actor, content.rift?.arrival ?? HOME);
        for (const { id, position } of world.actors) {
            if (isInside(rift.dungeon, position)) removeActor(id);
        }
        world.rift = null;
        world.returnTo = {};
        boss = undefined;
    };

    const keep = () => {
        if (world.rift?.closesAt === undefined) return;
        const { dungeon, objects, openedAt, completedAt } = world.rift;
        world.rift = {
            dungeon,
            objects,
            openedAt,
            ...(completedAt !== undefined && { completedAt }),
        };
    };

    const close = () => {
        if (!world.rift || world.rift.closesAt !== undefined) return;
        const delay = insiders().length > 0 ? toTicks(content.rift?.closeDelay ?? 0) : 0;
        world.rift = { ...world.rift, closesAt: world.tick + delay };
    };

    const enter = (actor: Actor) => {
        if (!world.rift || isInRift(actor)) return;
        const { [actor.id]: spot = world.rift.dungeon.entrance, ...others } = world.returnTo;
        world.returnTo = others;
        travel(actor, spot);
    };

    const goHome = (actor: Actor) => {
        if (!isInRift(actor)) return;
        world.returnTo = { ...world.returnTo, [actor.id]: { ...actor.position } };
        travel(actor, content.rift?.arrival ?? HOME);
        combat.heal(actor, getMaxHealth(content, actor));
    };

    const contextFor = (actor: Actor) => ({
        rift: world.rift,
        openRift: open,
        closeRift: close,
        keepRift: keep,
        enterRift: () => enter(actor),
        goHome: () => goHome(actor),
    });

    const respawnPoint = (actor: Actor): Vec2 => ({
        ...(world.rift && isInRift(actor) ? world.rift.dungeon.entrance : HOME),
    });

    return {
        goHome,

        /** Uses the closest object in reach. */
        interact(actor: Actor): void {
            const object = findObjectInReach(
                content,
                world.rift,
                actor.position,
                ({ interact }) => interact !== undefined,
            );
            if (!object) return;
            const { kind, position, def } = object;
            emit({ type: 'use', actor: actor.id, kind, position: { ...position } });
            def.interact?.(contextFor(actor));
        },

        /** Call after a player has moved. */
        touch(actor: Actor): void {
            const now = touched(actor);
            if (now?.key === touching.get(actor.id)) return;
            if (!now) {
                touching.delete(actor.id);
                return;
            }
            touching.set(actor.id, now.key);
            now.object.def.touch?.(contextFor(actor));
        },

        /** Where a dead player returns: the start of the rift they died in, or the town. */
        respawnPoint,

        /** Call once per tick, before the dead are removed. */
        update(): void {
            const { rift } = world;
            if (!rift) return;
            if (rift.completedAt === undefined && boss && boss.actor.health <= 0) {
                const exit = { kind: content.rift?.exit ?? '', position: boss.home };
                const objects = [...rift.objects, exit];
                world.rift = { ...rift, completedAt: world.tick, objects };
                for (const actor of insiders()) {
                    getUsedTo(actor);
                    // Also gets the dead back up, so that nobody misses the end.
                    actor.health = getMaxHealth(content, actor);
                }
            }
            if (rift.closesAt === undefined) return;
            if (world.tick >= rift.closesAt || insiders().length === 0) collapse();
        },

        isInside: (actor: Actor): boolean => isInRift(actor),

        /** Call when a player leaves the game. */
        leave(actor: Actor): Absence {
            touching.delete(actor.id);
            const { [actor.id]: returnTo, ...others } = world.returnTo;
            world.returnTo = others;
            const isDead = actor.health <= 0;
            return {
                kind: actor.kind,
                position: isDead ? respawnPoint(actor) : { ...actor.position },
                facing: actor.facing,
                health: isDead ? getActorDef(content, actor.kind).maxHealth : actor.health,
                cooldowns: { ...actor.cooldowns },
                buffs: actor.buffs,
                dungeon: world.rift?.dungeon,
                isInside: isInRift(actor),
                returnTo,
            };
        },

        /** Lets a new actor go on where someone left. */
        resume(actor: Actor, absence: Absence): void {
            const { position, facing, health, cooldowns, buffs, returnTo } = absence;
            const isSameRift =
                absence.dungeon !== undefined && absence.dungeon === world.rift?.dungeon;
            actor.health = health;
            actor.cooldowns = { ...cooldowns };
            actor.buffs = buffs;
            actor.facing = facing;
            const isLost = absence.isInside && !isSameRift;
            actor.position = { ...(isLost ? (content.rift?.arrival ?? HOME) : position) };
            if (isSameRift && returnTo)
                world.returnTo = { ...world.returnTo, [actor.id]: returnTo };
            getUsedTo(actor);
        },
    };
}
