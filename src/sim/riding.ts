import { getMoveFactor } from './actorStats.ts';
import { giveBuff, takeBuff } from './buffs.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import { getBodyName } from './forms.ts';
import { getWornItems } from './inventory.ts';
import type { SeatDef } from './items.ts';
import { getItemDef } from './items.ts';
import type { StatLine } from './stats.ts';
import type { Actor, World } from './world.ts';
import { listWornAffixes } from './wornAffixes.ts';

// Someone can ride on the back of an ally who wears a seat. They go wherever that one goes, and do anything else
// as ever. Who rides whom is only in `Actor.ridesOn`, and the rest is worked out from it every tick.

/** How close one has to be to hop on, in world units. */
export const RIDE_REACH = 3;

/** The seat that someone wears, if any. */
export function getSeat(content: Content, { inventory }: Pick<Actor, 'inventory'>) {
    if (!inventory) return undefined;
    for (const { kind } of getWornItems(inventory)) {
        const { seat } = getItemDef(content, kind);
        if (seat) return seat;
    }
    return undefined;
}

export const findMount = (actors: readonly Actor[], { ridesOn }: Pick<Actor, 'ridesOn'>) =>
    ridesOn === undefined ? undefined : actors.find(({ id }) => id === ridesOn);

export const findRiders = (actors: readonly Actor[], { id }: Pick<Actor, 'id'>): Actor[] =>
    actors.filter(({ ridesOn }) => ridesOn === id);

/** The seat of a mount for someone on it, for as long as it carries them. */
function getSeatFor(content: Content, rider: Actor, mount: Actor | undefined): SeatDef | undefined {
    if (!mount || mount === rider || rider.health <= 0 || mount.health <= 0) return undefined;
    if (getActorDef(content, mount).team !== getActorDef(content, rider).team) return undefined;
    // Nobody rides on a rider.
    if (mount.ridesOn !== undefined) return undefined;
    const seat = getSeat(content, mount);
    const body = getBodyName(content, rider);
    return seat && body !== undefined && seat.fits.includes(body) ? seat : undefined;
}

/** Whether someone could hop on now, or once they are close enough. */
export function canRide(
    content: Content,
    actors: readonly Actor[],
    rider: Actor,
    mount: Actor,
): boolean {
    if (rider.ridesOn !== undefined || !getSeatFor(content, rider, mount)) return false;
    return findRiders(actors, mount).length === 0 && findRiders(actors, rider).length === 0;
}

export const isInRideReach = ({ position: a }: Actor, { position: b }: Actor): boolean =>
    Math.hypot(a.x - b.x, a.y - b.y) <= RIDE_REACH;

/** What the affixes of a mount give whoever is on it, see `AffixDef.forRider`. */
function getRiderStats(content: Content, mount: Actor): StatLine {
    // In whole percent, as players see it.
    const pace = Math.round(getMoveFactor(content, mount, 'now') * 100) / 100;
    const sum: Record<string, number> = {};
    for (const { def, value } of listWornAffixes(content, mount))
        for (const [stat, amount] of Object.entries(def.forRider?.(value, { pace }) ?? {}))
            sum[stat] = (sum[stat] ?? 0) + amount;
    return sum;
}

/** Puts a rider where their mount is, with what it gives them. Clients do the same with their own player. */
export function followMount(content: Content, actors: readonly Actor[], rider: Actor): void {
    const mount = findMount(actors, rider);
    if (!mount) return;
    rider.position = { ...mount.position };
    rider.velocity = { ...mount.velocity };
    delete rider.drag;
    rider.fromMount = getRiderStats(content, mount);
}

/** Takes the buff of every seat, which nobody has who sits on none. */
function forgetRiding(content: Content, actor: Actor): void {
    for (const { seat } of Object.values(content.items ?? {}))
        if (seat && seat.gives in actor.buffs) takeBuff(actor, seat.gives);
}

/** They stand where they were carried to. */
export function dismount(content: Content, rider: Actor): void {
    delete rider.ridesOn;
    delete rider.fromMount;
    rider.velocity = { x: 0, y: 0 };
    forgetRiding(content, rider);
}

/** What a player asks for: to hop on someone, or off. */
export function ride(content: Content, world: World, rider: Actor, wish: number | 'off'): void {
    if (wish === 'off') {
        if (rider.ridesOn !== undefined) dismount(content, rider);
        return;
    }
    const mount = world.actors.find(({ id }) => id === wish);
    if (!mount || !canRide(content, world.actors, rider, mount) || !isInRideReach(rider, mount))
        return;
    // Out of whatever has picked them up.
    delete rider.carriedBy;
    rider.ridesOn = mount.id;
    followMount(content, world.actors, rider);
}

/** Call every tick, once everyone has moved. Without their seat, riders stand on their own feet again. */
export function updateRiders(content: Content, world: World): void {
    for (const rider of world.actors) {
        if (rider.ridesOn === undefined) {
            // Those who left while riding come back on their own feet, but with their buffs.
            if (rider.body !== undefined) forgetRiding(content, rider);
            continue;
        }
        const seat = getSeatFor(content, rider, findMount(world.actors, rider));
        if (!seat) {
            dismount(content, rider);
            continue;
        }
        if (!(seat.gives in rider.buffs)) giveBuff(content, rider, seat.gives, rider.ridesOn);
        followMount(content, world.actors, rider);
    }
}
