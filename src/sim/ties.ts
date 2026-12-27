import type { BuffName, SkillName, TieName } from './names.ts';
import { isHeavy } from './actorStats.ts';
import { giveBuff, takeBuff } from './buffs.ts';
import type { Attack, Combat } from './combat.ts';
import { TICK_RATE, toTicks } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { SimEvent } from './events.ts';
import type { Theme } from './theme.ts';
import type { TieVfx } from './vfx.ts';
import type { Actor, Vec2, World } from './world.ts';

/** Something that joins two ends, such as a ribbon. Plain data, replaced and never changed. */
export interface Tie {
    id: number;
    /** Key into `Content.ties`. */
    kind: TieName;
    /** Whoever made it. It ends when they die or leave. */
    owner: number;
    from: TieEnd;
    to: TieEnd;
    /** The ticks when it was made, and when it ends by itself. */
    since: number;
    until: number;
}

/** On an actor, by id, or on a spot on the ground. */
export type TieEnd = { actor: number } | { spot: Vec2 };

/** Everything about a kind of tie, in one place. */
export interface TieDef {
    /** How long it lasts, unless an end of it dies first. */
    seconds: number;
    theme: Theme;
    vfx: TieVfx;
    /** The share of a hit on one end that the other end takes too. */
    shares?: number;
    /** When one end is moved by someone, the other is dragged along, unless it is heavy. */
    dragsAlong?: boolean;
    /** The buff that both ends have for as long as they are tied. */
    gives?: BuffName;
    /** An end on the ground goes round its spot, this far away, once in so many seconds. */
    circles?: { radius: number; seconds: number };
    /**
     * A skill that its owner uses every so many seconds, on top of what they are doing. It needs
     * `outlivesUser`.
     */
    casts?: { skill: SkillName; every: number };
}

/** For actors that can only make so many ties at once, such as from the ribbons of a dress. */
export interface TieSupply {
    count: number;
    /** What most of them are used for, such as to try out what spends them. */
    usual: TieName;
    /** The buffs whose stacks say how many they still have, and how many are out. */
    kept: BuffName;
    out: BuffName;
}

/** A tie as skills see it, with where its ends are now. */
export interface TieInUse {
    readonly id: number;
    readonly kind: TieName;
    readonly ends: readonly { readonly position: Vec2; readonly actor?: Actor }[];
}

/** Ends further apart than this are in different places, such as the town and a rift. */
const TORN_AT = 40;

export function getTieDef(content: Content, kind: TieName): TieDef {
    const def = content.ties?.[kind];
    if (!def) throw new Error(`Unknown kind of tie: ${kind}`);
    return def;
}

/** Where an end is at this tick, which may be between two. Nowhere if its actor is gone. */
export function getEndPosition(
    content: Content,
    { kind, since }: Pick<Tie, 'kind' | 'since'>,
    end: TieEnd,
    tick: number,
    findActor: (id: number) => Pick<Actor, 'position'> | undefined,
): Vec2 | undefined {
    if ('actor' in end) return findActor(end.actor)?.position;
    const { circles } = getTieDef(content, kind);
    if (!circles) return end.spot;
    const angle = ((tick - since) / (circles.seconds * TICK_RATE)) * Math.PI * 2;
    return {
        x: end.spot.x + Math.cos(angle) * circles.radius,
        y: end.spot.y + Math.sin(angle) * circles.radius,
    };
}

/** What a player's ties look like to skills. */
function findTies(content: Content, world: World, owner: number): TieInUse[] {
    const findActor = (id: number) =>
        world.actors.find((actor) => actor.id === id && actor.health > 0);
    return (world.ties ?? []).flatMap((tie) => {
        if (tie.owner !== owner) return [];
        const ends = [tie.from, tie.to].flatMap((end) => {
            const position = getEndPosition(content, tie, end, world.tick, findActor);
            const actor = 'actor' in end ? findActor(end.actor) : undefined;
            return position ? [{ position: { ...position }, ...(actor && { actor }) }] : [];
        });
        return ends.length === 2 ? [{ id: tie.id, kind: tie.kind, ends }] : [];
    });
}

/** Makes ties, and does what they do. Only the server decides about that. */
export function createTies(
    content: Content,
    world: World,
    combat: () => Combat,
    emit: (event: SimEvent) => void,
    cast: (user: Actor, skill: SkillName, buffs: Actor['buffs']) => void,
    /** The closest place to a spot where someone of this radius has room. */
    findSpot: (spot: Vec2, radius: number) => Vec2,
) {
    const findActor = (id: number) =>
        world.actors.find((actor) => actor.id === id && actor.health > 0);
    const ofOwner = (owner: number) => (world.ties ?? []).filter((tie) => tie.owner === owner);

    const whoIsAt = (tie: Tie): number[] =>
        [tie.from, tie.to].flatMap((end) => ('actor' in end ? [end.actor] : []));

    /** The other ends of whatever ties this actor to someone, by the def that says what it does. */
    const findPartners = ({ id }: Actor) =>
        (world.ties ?? []).flatMap((tie) => {
            const others = whoIsAt(tie);
            if (others.length !== 2 || !others.includes(id)) return [];
            const partner = findActor(others.find((other) => other !== id) ?? -1);
            return partner ? [{ partner, def: getTieDef(content, tie.kind) }] : [];
        });

    const remove = (gone: readonly Tie[], snaps = false) => {
        if (gone.length === 0) return;
        world.ties = (world.ties ?? []).filter((tie) => !gone.includes(tie));
        for (const tie of gone) {
            const { gives } = getTieDef(content, tie.kind);
            const ends = [tie.from, tie.to].flatMap((end) => {
                // Also of someone who has just died, but is still there.
                const position = getEndPosition(content, tie, end, world.tick, (id) =>
                    world.actors.find((actor) => actor.id === id),
                );
                const isOwner = 'actor' in end && end.actor === tie.owner;
                return position && !isOwner ? [{ ...position }] : [];
            });
            emit({
                ...{ type: 'untie', actor: tie.owner, kind: tie.kind, ends },
                ...(snaps && { snaps }),
            });
            if (gives === undefined) continue;
            for (const id of whoIsAt(tie)) {
                const isTiedStill = world.ties.some(
                    (other) =>
                        whoIsAt(other).includes(id) &&
                        getTieDef(content, other.kind).gives === gives,
                );
                const actor = findActor(id);
                if (actor && !isTiedStill) takeBuff(actor, gives);
            }
        }
    };

    /** Sets the buffs that count them, which also brings back any that got lost. */
    const count = (actor: Actor) => {
        const { ties: supply } = getActorDef(content, actor);
        if (!supply) return;
        const out = Math.min(supply.count, ofOwner(actor.id).length);
        for (const [buff, wanted] of [
            [supply.kept, supply.count - out],
            [supply.out, out],
        ] as const) {
            const has = actor.buffs[buff]?.stacks ?? 0;
            if (wanted > has) giveBuff(content, actor, buff, actor.id, { stacks: wanted - has });
            else if (wanted < has) takeBuff(actor, buff, has - wanted);
        }
    };

    return {
        of: (owner: Actor) => findTies(content, world, owner.id),

        /** Someone who has none left lets go of their oldest one for it. */
        tie(owner: Actor, kind: TieName, from: TieEnd, to: TieEnd): void {
            const { seconds, gives, circles } = getTieDef(content, kind);
            const place = (end: TieEnd): TieEnd =>
                circles && 'spot' in end ? { spot: findSpot(end.spot, circles.radius) } : end;
            const { ties: supply } = getActorDef(content, owner);
            // Tying the same two together again starts it over.
            const pair = [from, to].flatMap((end) => ('actor' in end ? [end.actor] : []));
            if (gives !== undefined)
                remove(
                    ofOwner(owner.id).filter(
                        (tie) => tie.kind === kind && pair.every((id) => whoIsAt(tie).includes(id)),
                    ),
                );
            const theirs = ofOwner(owner.id);
            if (supply && theirs.length >= supply.count)
                remove(theirs.slice(0, theirs.length - supply.count + 1));
            const tie: Tie = {
                ...{ id: world.nextId++, kind, owner: owner.id, from: place(from), to: place(to) },
                ...{ since: world.tick, until: world.tick + toTicks(seconds) },
            };
            world.ties = [...(world.ties ?? []), tie];
            count(owner);
            if (gives === undefined) return;
            for (const id of whoIsAt(tie)) {
                const actor = findActor(id);
                if (actor) giveBuff(content, actor, gives, owner.id);
            }
        },

        untie(owner: Actor, id: number, snaps = false): void {
            remove(
                ofOwner(owner.id).filter((tie) => tie.id === id),
                snaps,
            );
            count(owner);
        },

        /**
         * Call before someone leaves or becomes someone else, while they can still lose what a tie gave
         * them. Also ends what others tied them with.
         */
        forget(id: number): void {
            remove(
                (world.ties ?? []).filter((tie) => tie.owner === id || whoIsAt(tie).includes(id)),
            );
        },

        /**
         * A hit landed. What is shared was already through someone's defences, and sets off nothing. Two
         * who are tied more than once share no more for it.
         */
        share({ source, target, types }: Attack, amount: number): void {
            if (amount <= 0) return;
            const partners = new Map<Actor, number>();
            for (const { partner, def } of findPartners(target))
                partners.set(partner, Math.max(partners.get(partner) ?? 0, def.shares ?? 0));
            for (const [partner, share] of partners) {
                if (share <= 0) continue;
                combat().attack(
                    {
                        ...{ source, target: partner, amount: amount * share },
                        ...(types && { types }),
                        ...{ cause: 'tie', quiet: true, defended: true },
                    },
                    () => {},
                );
            }
        },

        /** Someone was moved by this much. Whoever is being moved on their own account isn't dragged. */
        drag(target: Actor, by: Vec2, seconds: number): void {
            for (const { partner, def } of findPartners(target)) {
                if (!def.dragsAlong || isHeavy(content, partner)) continue;
                if (partner.drag && !partner.drag.along) continue;
                if (getActorDef(content, partner).fixed) continue;
                const ticks = toTicks(seconds);
                const pace = TICK_RATE / ticks;
                const velocity = { x: by.x * pace, y: by.y * pace };
                partner.drag = { velocity, ticksLeft: ticks, along: true };
            }
        },

        /** Call once per tick, before the dead are removed. */
        update(): void {
            const ties = world.ties ?? [];
            if (ties.length > 0) {
                remove(
                    ties.filter((tie) => {
                        if (tie.until <= world.tick || !findActor(tie.owner)) return true;
                        const [from, to] = [tie.from, tie.to].map((end) =>
                            getEndPosition(content, tie, end, world.tick, findActor),
                        );
                        return !from || !to || Math.hypot(from.x - to.x, from.y - to.y) > TORN_AT;
                    }),
                );
                for (const { kind, owner, since } of world.ties ?? []) {
                    const { casts } = getTieDef(content, kind);
                    const user = findActor(owner);
                    if (!casts || !user) continue;
                    if ((world.tick - since) % toTicks(casts.every) === 0)
                        cast(user, casts.skill, user.buffs);
                }
            }
            for (const actor of world.actors) if (actor.health > 0) count(actor);
        },
    };
}

/** Where on the straight way from one point to another it is closest to a third, as a share of the way. */
export function getClosestPart(point: Vec2, from: Vec2, to: Vec2): number {
    const [x, y] = [to.x - from.x, to.y - from.y];
    const length = x * x + y * y;
    if (length === 0) return 0;
    return Math.min(1, Math.max(0, ((point.x - from.x) * x + (point.y - from.y) * y) / length));
}

/** From a point to the closest one on the straight line between two others. */
export function distanceToLine(point: Vec2, from: Vec2, to: Vec2): number {
    const [x, y] = [to.x - from.x, to.y - from.y];
    const part = getClosestPart(point, from, to);
    return Math.hypot(point.x - from.x - x * part, point.y - from.y - y * part);
}

/**
 * How far along the way from one point to another a circle first touches a point, as a share of the way,
 * if it touches it at all. 0 if it does from the start.
 */
export function getTouchPart(point: Vec2, from: Vec2, to: Vec2, radius: number): number {
    const [x, y] = [to.x - from.x, to.y - from.y];
    const length = Math.hypot(x, y);
    if (length === 0) return 0;
    const [dx, dy] = [point.x - from.x, point.y - from.y];
    const along = (dx * x + dy * y) / length;
    const aside = (dx * y - dy * x) / length;
    const before = Math.sqrt(Math.max(0, radius * radius - aside * aside));
    return Math.max(0, along - before) / length;
}
