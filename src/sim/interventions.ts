import { isMissing, lock, unlock } from './collection.ts';
import { setAccount } from './accounts.ts';
import { refresh } from './actorFields.ts';
import { getMaxHealth, getRadius, getVesselAmount, getVesselSize } from './actorStats.ts';
import { giveBuff } from './buffs.ts';
import type { Combat } from './combat.ts';
import { changeBarrier, getSettledBarrier } from './defences.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import { isInside } from './dungeon.ts';
import type { Experience } from './experience.ts';
import type { Ground } from './ground.ts';
import type { Item } from './items.ts';
import type { Loot, NewItem } from './loot.ts';
import { slide } from './movement.ts';
import type { Rifts } from './rift.ts';
import { getOpenRiftLevel } from './rift.ts';
import { restockShops } from './shopStock.ts';
import type { Actor, Traits, Vec2, World } from './world.ts';
import { spawnActor } from './world.ts';

// Changes to a world from outside the rules of the game, for whoever runs it, such as to set up a
// situation to try something in. Only between two ticks. What happens because of them follows the
// rules again: whoever is killed drops their loot, and whoever reaches a level hears about it.

/** How far apart the members of a unit appear, in their radius. */
const GAP = 2.4;
/** How far from the boss someone arrives who is sent there, so that it doesn't wake at once. */
const BOSS_DISTANCE = 14;
/** How much room an item on the ground needs around it. */
const DROP_ROOM = 0.3;

export type Interventions = ReturnType<typeof createInterventions>;

export function createInterventions(
    content: Content,
    world: World,
    {
        combat,
        experience,
        loot,
        rifts,
        groundFor,
        removeActor,
    }: {
        combat: Pick<Combat, 'wear'>;
        experience: Experience;
        loot: Pick<Loot, 'hand' | 'drop'>;
        rifts: Rifts;
        groundFor: (world: World) => Ground;
        removeActor: (id: number) => void;
    },
) {
    /** Whether someone could stand there: in the town, or on the floor of the open rift. */
    const isGround = (position: Vec2): boolean => groundFor(world).isOpen(position);

    /** Fills up what someone's class spends, with as many of each kind as of the others. What is tied to others comes home by itself. */
    const fillVessel = (actor: Actor): void => {
        const { vessel, ties } = getActorDef(content, actor);
        if (!vessel || ties) return;
        const count = (buff: string) => actor.buffs[buff]?.stacks ?? 0;
        const missing = (getVesselSize(content, actor) ?? 0) - getVesselAmount(vessel, actor);
        for (let given = 0; given < missing; given++) {
            const rarest = vessel.buffs.toSorted((one, other) => count(one) - count(other))[0];
            if (rarest !== undefined) giveBuff(content, actor, rarest, actor.id);
        }
    };

    /** Whether it belongs to the town or the open rift, be it a wall or the sea. */
    const isInBounds = (position: Vec2): boolean => {
        const { width, height } = content.room;
        if (world.rift && isInside(world.rift.dungeon, position)) return true;
        return Math.abs(position.x) <= width / 2 && Math.abs(position.y) <= height / 2;
    };

    /** The place itself, or the closest one next to it that isn't inside anything solid. */
    const findFree = (position: Vec2, radius: number): Vec2 =>
        groundFor(world).findSpot(position, radius);

    /** How far one gets on a straight line, up to the first wall. */
    const findReachable = (from: Vec2, to: Vec2, radius: number): Vec2 => {
        const body = { position: { ...from }, velocity: { x: 0, y: 0 } };
        slide(body, { x: to.x - from.x, y: to.y - from.y }, radius, groundFor(world));
        return body.position;
    };

    /** Takes someone to a place, or as close as they fit. Returns false if nobody can be there. */
    const send = (actor: Actor, to: Vec2): boolean => {
        const spot = findFree(to, getRadius(content, actor));
        if (!isInBounds(to) || !(isGround(to) || isGround(spot))) return false;
        rifts.travel(actor, spot);
        return true;
    };

    return {
        send,

        /**
         * Moves whatever is in the sea to the closest deck, for a world that was kept from before the
         * town was what it is now.
         */
        bringAshore(): void {
            if (!content.room.decks) return;
            const { dungeon } = world.rift ?? {};
            const isLost = ({ position }: { position: Vec2 }) =>
                !(dungeon && isInside(dungeon, position)) && !isGround(position);
            for (const actor of world.actors.filter(isLost))
                actor.position = findFree(actor.position, getRadius(content, actor));
            world.plainEntities = world.plainEntities.map((entity) =>
                isLost(entity) ? { ...entity, position: findFree(entity.position, 0) } : entity,
            );
            world.drops = world.drops.map((drop) => {
                if (!isLost(drop)) return drop;
                const position = findFree(drop.position, DROP_ROOM);
                return { ...drop, position, from: { ...position } };
            });
        },

        /**
         * Adds a whole unit of so many, awake and around a place, or in front of the wall if that is
         * behind one as seen by `viewer`. Each has the buffs, and the first the label.
         */
        spawnUnit(
            kind: string,
            size: number,
            at: Vec2,
            viewer: Pick<Actor, 'position'>,
            { label, buffs = {} }: Pick<Traits, 'buffs' | 'label'> = {},
        ): Actor[] {
            const isBehind = !isGround(at) || !groundFor(world).route(viewer.position, at, 0);
            const middle = isBehind ? findReachable(viewer.position, at, 0.5) : at;
            const unit = { id: world.nextId++, size };
            return Array.from({ length: size }, (_, index) => {
                const actor = spawnActor(world, content, kind, middle, {
                    ...{ buffs, unit },
                    ...(index === 0 && label !== undefined && { label }),
                });
                const radius = getRadius(content, actor);
                // A spiral, as evenly filled as a sunflower.
                const [angle, distance] = [index * 2.4, radius * GAP * Math.sqrt(index)];
                const spot = {
                    x: middle.x + Math.cos(angle) * distance,
                    y: middle.y + Math.sin(angle) * distance,
                };
                actor.position = findReachable(findFree(middle, radius), spot, radius);
                return actor;
            });
        },

        /** Takes someone out of the world, without them dying. */
        dismiss: (id: number): void => removeActor(id),

        /** Kills someone, as `killer`. Returns false for those who never lose health. */
        kill(actor: Actor, killer: Actor): boolean {
            if (actor.invulnerable ?? getActorDef(content, actor).invulnerable) return false;
            combat.wear(actor, actor.health, killer.id);
            return actor.health <= 0;
        },

        /** Full health, stamina, resistances, barrier and whatever their skills cost. The dead get up where they are. */
        restore(actor: Actor): void {
            refresh(actor, 'restoring');
            actor.health = getMaxHealth(content, actor);
            changeBarrier(actor, getSettledBarrier(content, actor));
            fillVessel(actor);
        },

        giveExperience: (actor: Actor, amount: number): void => experience.give(actor, amount),

        /** Returns whether it went in their bag, rather than at their feet. */
        giveItem: (actor: Actor, made: Omit<Item, 'id'>): { item: Item; isInBag: boolean } =>
            loot.hand(made, actor),

        /** Drops new items at someone's feet, unidentified where a monster's would be. Returns them. */
        dropItems: (actor: Actor, made: readonly NewItem[]): Item[] =>
            loot.drop(made, actor.position, undefined, { unidentified: true }),

        /** Gives every player new shelves, as when a boss dies. */
        restockShops: (): void => restockShops(content, world),

        /**
         * Goes on or back to a level, as if the boss of the level below was the highest one killed. Returns the
         * highest level that is open then.
         */
        unlockRifts(level: number): number {
            world.completedRiftLevel = level - 1;
            restockShops(content, world);
            return getOpenRiftLevel(content, world);
        },

        /** Gives a player scrap, or takes what they have of it. Returns how much they have then, if they can. */
        giveScrap(actor: Actor, amount: number): number | undefined {
            const account = world.accounts?.[actor.account ?? -1];
            if (!account) return undefined;
            const scrap = Math.min(Math.max(0, account.scrap + amount), Number.MAX_SAFE_INTEGER);
            setAccount(world, actor, { ...account, scrap });
            return scrap;
        },

        /**
         * Adds these kinds to a player's collection as if they had handed them in, or takes them out. Returns
         * how many that changed, if they can have any.
         */
        changeCollection(
            actor: Actor,
            to: 'unlock' | 'lock',
            kinds: readonly string[],
        ): number | undefined {
            const account = world.accounts?.[actor.account ?? -1];
            if (!account) return undefined;
            const { collection } = account;
            const changing = kinds.filter((kind) =>
                to === 'unlock'
                    ? isMissing(content, collection, kind)
                    : collection.kinds.includes(kind),
            );
            const now =
                to === 'unlock'
                    ? changing.reduce((one, kind) => unlock(content, one, kind).account, account)
                    : lock(content, account, (kind) => changing.includes(kind));
            if (changing.length > 0) setAccount(world, actor, now);
            return changing.length;
        },

        /**
         * Opens a rift at a level, in place of any other, and takes someone in. It is in this place, or in any, and has
         * this difficulty, or the usual one.
         */
        openRift(actor: Actor, level: number, place?: string, difficulty?: string): void {
            rifts.replace(level, { asked: place, difficulty });
            rifts.enter(actor);
        },

        /**
         * Takes someone to a place for trying fights out, see `Rift.training`: this one, at this level and difficulty, or
         * the usual one. Whoever is there already stays where they are while only the level or difficulty changes.
         */
        train(actor: Actor, place: string, level: number, difficulty?: string): void {
            rifts.train(actor, place, { level, difficulty });
        },

        /** Takes someone to the boss of the open rift, or to its end if it has none. Returns false without a rift. */
        sendToBoss(actor: Actor): boolean {
            const { rift } = world;
            const home = rifts.getEnd();
            if (!rift || !home) return false;
            const radius = getRadius(content, actor);
            // Towards the entrance as one walks, so into the room rather than behind the boss.
            const ground = groundFor(world);
            let at = home;
            for (let left = BOSS_DISTANCE; left > 0; left--) {
                const way = ground.route(at, rift.dungeon.entrance, radius);
                const { x, y } = way?.direction ?? { x: 0, y: 1 };
                at = findReachable(at, { x: at.x + x, y: at.y + y }, radius);
            }
            return send(actor, at);
        },

        /** Returns to the town, as the recall does, or to its middle for those who are there. */
        sendHome(actor: Actor): void {
            if (rifts.isInside(actor)) rifts.goHome(actor);
            else send(actor, { x: 0, y: 0 });
        },

        isInRift: (actor: Actor): boolean => rifts.isInside(actor),
    };
}
