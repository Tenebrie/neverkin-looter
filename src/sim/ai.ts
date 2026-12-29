import type { Wish } from './auction.ts';
import type { SkillName } from './names.ts';
import { getMaxHealth, getMoveFactor, getRadius, getSkillSpeed } from './actorStats.ts';
import { toTicks } from './config.ts';
import type { ActorDef, Content, Think } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { Ground, Route } from './ground.ts';
import { getHeavyTurn, getHeavyTurnTo } from './heavyTurns.ts';
import { mayGoFor } from './pens.ts';
import { hashToFloat } from './rng.ts';
import { findOpponents, getMainSkill, hasNeeds, isReady } from './skills.ts';
import { getStats } from './stats.ts';
import { changeSpot, prowl, RING_REACH } from './waiting.ts';
import type { Actor, ActorInput, World } from './world.ts';

/**
 * Where someone is in the auction, see `auction.ts`: it is their turn to attack, or they wait for it. Or they are
 * free to do as they like, as there is no auction, or nobody has to wait.
 */
export type AuctionRole = 'called' | 'waiting' | 'free';

/** Start attacking a little inside full range, so a target stepping back is still hit. */
const COMFORTABLE_RANGE = 0.8;
/** How close a player must come to wake a monster, and how far it then wakes others. */
const WAKE_DISTANCE = 11;
const PACK_DISTANCE = 5;

const between = (a: Actor, b: Actor) =>
    Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);

/** The nearest opponent that can be reached. */
function findWay(world: World, content: Content, actor: Actor, ground: Ground) {
    const radius = getRadius(content, actor);
    const nearest = findOpponents(world, content, actor)
        .filter((target) => mayGoFor(world, actor, target))
        .map((target) => ({ target, distance: between(actor, target) }))
        .sort((a, b) => a.distance - b.distance);
    for (const { target } of nearest) {
        const route = ground.route(actor.position, target.position, radius);
        if (route) return { target, route };
    }
    return undefined;
}

/** Walks around a corner, looking where it is going. */
const follow = ({ position: { x, y } }: Actor, { direction }: Route): ActorInput => ({
    move: direction,
    aim: { x: x + direction.x * 5, y: y + direction.y * 5 },
});

/**
 * The straight line to someone, if attacks get there: the way itself, or the one across water and low things. Seeing someone is
 * not being able to walk there, so whoever comes closer has to go by the route all the same.
 */
const getLine = ({ direct, direction, distance, inSight }: Route) =>
    direct ? { direction, distance } : inSight;

/** How far away its main skill, or the one given, should be used from. */
const reachOf = (content: Content, actor: Actor, target: Actor, skill?: SkillName): number => {
    const name = skill ?? getMainSkill(content, actor) ?? '';
    return (getSkillDef(content, name).area.range + getRadius(content, target)) * COMFORTABLE_RANGE;
};

/** Slowed further than this, nobody charges at anyone. */
const FIT_TO_CHARGE = 0.6;

/**
 * The first of its skills that is ready and in range, or -1. So list short ones before long ones. `isApart` leaves
 * out those that take it there, as nothing gets anyone over water.
 */
const findSkill = (
    content: Content,
    actor: Actor,
    target: Actor,
    distance: number,
    isApart = false,
): number =>
    getActorDef(content, actor).skills.findIndex((name) => {
        const { leastDistance = 0, carries } = getSkillDef(content, name);
        return (
            isReady(content, actor, name) &&
            hasNeeds(content, actor, name) &&
            distance >= leastDistance &&
            distance <= reachOf(content, actor, target, name) &&
            (!carries || (!isApart && getMoveFactor(content, actor, 'heard') >= FIT_TO_CHARGE))
        );
    });

const STILL = { x: 0, y: 0 };

/** Whoever can be there in this many seconds gets a turn to attack someone before they set off. */
const COMES_WITHIN = 1;

/** How fast someone moves away from an actor, in units per second, or towards it if negative. */
function getAwaySpeed({ position }: Actor, target: Actor): number {
    const [x, y] = [target.position.x - position.x, target.position.y - position.y];
    return (target.velocity.x * x + target.velocity.y * y) / Math.max(0.01, Math.hypot(x, y));
}

/** Whom it would attack if it was its turn: someone in reach of a skill, or soon in reach of its first. */
function listRival(
    content: Content,
    actor: Actor,
    target: Actor,
    distance: number,
    skill: number,
): Pick<Wish, 'against'> {
    const { moveSpeed } = getActorDef(content, actor);
    const first = getMainSkill(content, actor);
    const nearing =
        moveSpeed * getMoveFactor(content, actor, 'heard') - getAwaySpeed(actor, target);
    const comes =
        first !== undefined &&
        isReady(content, actor, first) &&
        distance - reachOf(content, actor, target) <= Math.max(0, nearing) * COMES_WITHIN;
    return skill >= 0 || comes ? { against: target.id } : {};
}

/** Whoever gets away faster than this share of how fast one runs is followed, rather than circled. */
const FLEEING = 0.3;

/** What someone does up close who waits for their turn, or undefined if they have to come closer first, or stay close. */
function waitClose(
    { tick }: World,
    content: Content,
    actor: Actor,
    ground: Ground,
    { target, route }: { target: Actor; route: Route },
): Wish | undefined {
    const radius = getRadius(content, actor);
    const touching = radius + getRadius(content, target);
    const isFleeing = getAwaySpeed(actor, target) > getActorDef(content, actor).moveSpeed * FLEEING;
    if (isFleeing || route.distance > touching + RING_REACH) return undefined;
    const skill = findSkill(content, actor, target, route.distance);
    return {
        move: prowl({ actor, target, route, ground, tick, radius, touching }),
        aim: { ...target.position },
        ...listRival(content, actor, target, route.distance, skill),
    };
}

/** Walks around whatever is in between, and attacks on the way whoever is in reach across water or something low. */
function goAround(
    content: Content,
    actor: Actor,
    { target, route }: { target: Actor; route: Route },
): Wish {
    const { inSight } = route;
    const skill = inSight ? findSkill(content, actor, target, inSight.distance, true) : -1;
    if (skill < 0) return follow(actor, route);
    return { move: STILL, aim: { ...target.position }, skill, against: target.id };
}

/** Goes up to the nearest opponent and attacks. */
export const chase: Think = (world, content, actor, ground, role) => {
    const way = findWay(world, content, actor, ground);
    if (!way) return undefined;
    const { target, route } = way;
    if (!route.direct) return goAround(content, actor, way);
    const waiting = role === 'waiting' && waitClose(world, content, actor, ground, way);
    if (waiting) return waiting;
    const aim = { ...target.position };
    const skill = findSkill(content, actor, target, route.distance);
    const rival = listRival(content, actor, target, route.distance, skill);
    if (skill < 0) {
        const touching = getRadius(content, actor) + getRadius(content, target);
        return { move: route.distance <= touching ? STILL : route.direction, aim, ...rival };
    }
    // Skills that let their user move are used on the way.
    const isClose = route.distance <= reachOf(content, actor, target);
    return { move: isClose ? STILL : route.direction, aim, skill, ...rival };
};

/** Whoever goes around someone faster than this share of how fast that one turns is hard to hit where they are. */
const KEEPS_UP = 0.5;

/** How fast someone goes around an actor, in radians per second, towards its right if positive. */
function getCircling({ position, velocity }: Actor, target: Actor): number {
    const [x, y] = [target.position.x - position.x, target.position.y - position.y];
    const [dx, dy] = [target.velocity.x - velocity.x, target.velocity.y - velocity.y];
    return (x * dy - y * dx) / Math.max(0.1, x * x + y * y);
}

/**
 * Someone is in full turn once they turn faster than this share of how fast they can, and whoever goes along with that at this
 * share of it stays at their back on purpose.
 */
const IN_FULL_TURN = 0.8;
const GOES_ALONG = 0.3;

/**
 * Fights as `think` says, for those who turn with their weight, see `HeavyTurn`. Whoever runs around them gets to their back, as
 * they come round too late. But that doesn't go on forever:
 * - They don't turn towards someone who comes round to their front by themselves. They stand and wait, and strike as soon
 *   as their blow lands where that one is about to be.
 * - Whoever stays at their back though they are in full turn gets the skill `allAround`, if they have one.
 */
export const brawl =
    (think: Think, allAround?: SkillName): Think =>
    (world, content, actor, ground, role) => {
        const input = think(world, content, actor, ground, role);
        const def = getActorDef(content, actor);
        const heavy = getHeavyTurn(def);
        const name = typeof input?.skill === 'number' ? def.skills[input.skill] : undefined;
        const target = world.actors.find(({ id }) => id === input?.against);
        if (!input || !heavy || name === undefined || !target) return input;
        const { position, facing, turnRate = 0 } = actor;
        const [dx, dy] = [target.position.x - position.x, target.position.y - position.y];
        /** How far to its right they are, more or less. */
        const aside = dy * Math.cos(facing) - dx * Math.sin(facing);
        const isBehind = dx * Math.cos(facing) + dy * Math.sin(facing) < 0;
        const circling = getCircling(actor, target);
        const goesAlong = circling * Math.sign(turnRate) > heavy.most * GOES_ALONG;
        const isInFullTurn = Math.abs(turnRate) > heavy.most * IN_FULL_TURN;
        if (allAround && isBehind && goesAlong && isInFullTurn) {
            const { range } = getSkillDef(content, allAround).area;
            const isInReach = Math.hypot(dx, dy) <= range + getRadius(content, target);
            if (isInReach && isReady(content, actor, allAround))
                return { ...input, skill: def.skills.indexOf(allAround) };
        }
        const isComing = circling * aside < 0 && Math.abs(circling) > heavy.most * KEEPS_UP;
        if (!isComing) return input;
        const { windup } = getSkillDef(content, name);
        const by = (circling * windup) / getSkillSpeed(content, actor, 'heard', name);
        const [cos, sin] = [Math.cos(by), Math.sin(by)];
        const aim = {
            x: position.x + dx * cos - dy * sin,
            y: position.y + dx * sin + dy * cos,
        };
        if (getHeavyTurnTo(actor, aim, heavy) <= heavy.strikesWithin) return { ...input, aim };
        const ahead = { x: position.x + Math.cos(facing), y: position.y + Math.sin(facing) };
        return { move: input.move, aim: ahead, against: target.id };
    };

/**
 * How far beside the target it heads for, as a share of how far away it is. Higher spirals in more
 * widely, and too high would circle the target for good.
 */
const BESIDE = 0.7;
/** Closer than this many times its reach, it turns to face the target rather than where it goes. */
const FACING_REACH = 2;

/**
 * Goes up to the nearest opponent and attacks, as `chase` does, but from a side: it heads for a point beside the
 * target, and closer to the target the closer it gets. `getSide` says where around the target that is, as an angle,
 * from the one at which it is now.
 */
const approach =
    (getSide: (actor: Actor, target: Actor, straight: number) => number): Think =>
    (world, content, actor, ground, role) => {
        const way = findWay(world, content, actor, ground);
        if (!way) return undefined;
        const { target, route } = way;
        if (!route.direct) return goAround(content, actor, way);
        const waiting = role === 'waiting' && waitClose(world, content, actor, ground, way);
        if (waiting) return waiting;
        const { position } = actor;
        const straight = Math.atan2(position.y - target.position.y, position.x - target.position.x);
        const around = getSide(actor, target, straight);
        const beside = route.distance * BESIDE;
        const goal = {
            x: target.position.x + Math.cos(around) * beside,
            y: target.position.y + Math.sin(around) * beside,
        };
        const toGoal = ground.route(position, goal, getRadius(content, actor));
        const direction = toGoal?.direct ? toGoal.direction : route.direction;
        const reach = reachOf(content, actor, target);
        const isNear = route.distance <= reach * FACING_REACH;
        const skill = findSkill(content, actor, target, route.distance);
        const aim =
            isNear || skill >= 0 || actor.action
                ? { ...target.position }
                : { x: position.x + direction.x * 5, y: position.y + direction.y * 5 };
        const rival = listRival(content, actor, target, route.distance, skill);
        if (skill < 0) return { move: direction, aim, ...rival };
        return { move: route.distance <= reach ? STILL : direction, aim, skill, ...rival };
    };

/**
 * Each from a side of its own, turned from the straight way by up to `widest` radians. Every other one takes the
 * other side. A pack that does this spreads out and comes from several sides, rather than in a line.
 */
export const surround = (widest: number): Think =>
    approach(({ id }, _target, straight) => {
        const side = id % 2 === 0 ? 1 : -1;
        return straight + side * widest * (0.25 + 0.75 * hashToFloat(id, 1));
    });

/** Turned further than this from the straight way, in radians, it would circle its target rather than get there. */
const WIDEST_FLANK = 1.2;

/** From whichever side of its opponent is closer, rather than from where they look. */
export const flank: Think = approach((_actor, { facing }, straight) => {
    const offFront = Math.atan2(Math.sin(straight - facing), Math.cos(straight - facing));
    const toSide = Math.sign(offFront || 1) * (Math.PI / 2) - offFront;
    return straight + Math.max(-WIDEST_FLANK, Math.min(WIDEST_FLANK, toSide));
});

/**
 * Does what `think` says in bursts, and stands still between them, doing nothing else: which gives
 * its opponents a window. Each monster has a rhythm of its own, with bursts of `go` seconds and
 * pauses of `rest`, both somewhere in the ranges given. Whoever has a turn to attack, or waits for one, doesn't pause.
 */
export const inBursts =
    (
        think: Think,
        go: readonly [least: number, most: number],
        rest: readonly [least: number, most: number],
    ): Think =>
    (world, content, actor, ground, role = 'free') => {
        const input = think(world, content, actor, ground, role);
        if (!input || role !== 'free') return input;
        const within = ([least, most]: readonly [number, number], salt: number) =>
            toTicks(least + (most - least) * hashToFloat(actor.id, salt));
        const [going, resting] = [within(go, 2), within(rest, 3)];
        // Not all at once, even if they woke together.
        const at = (world.tick + Math.floor(hashToFloat(actor.id, 4) * 1000)) % (going + resting);
        return at < going ? input : { move: STILL, aim: input.aim };
    };

/**
 * Goes where `think` says, but in curves: its way bends to one side and then to the other, by up to `widest` radians, and
 * back again within so many seconds. Up close and in a fight it goes straight.
 */
export const weave =
    (think: Think, widest: number, seconds: number): Think =>
    (world, content, actor, ground, role) => {
        const input = think(world, content, actor, ground, role);
        if (!input || input.skill !== undefined || role === 'waiting') return input;
        const turns = world.tick / toTicks(seconds) + hashToFloat(actor.id, 5);
        const angle = Math.sin(turns * Math.PI * 2) * widest;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const { x, y } = input.move;
        const move = { x: x * cos - y * sin, y: x * sin + y * cos };
        const { position } = actor;
        const radius = getRadius(content, actor);
        const spot = { x: position.x + move.x, y: position.y + move.y };
        // Not into a wall or the water.
        return ground.route(position, spot, radius)?.direct ? { ...input, move } : input;
    };

/** Attacks from afar, also across water, and backs off from anyone closer than this. */
export const keepDistance =
    (least: number): Think =>
    (world, content, actor, ground, role) => {
        const way = findWay(world, content, actor, ground);
        if (!way) return undefined;
        const { target, route } = way;
        const line = getLine(route);
        if (!line) return follow(actor, route);
        const { distance, direction } = line;
        const skill = findSkill(content, actor, target, distance, !route.direct);
        const aim = { ...target.position };
        const rival = skill >= 0 ? { against: target.id } : {};
        if (role === 'waiting') {
            const { tick } = world;
            const radius = getRadius(content, actor);
            const touching = radius + getRadius(content, target);
            const around = { actor, target, route, ground, tick, radius, touching };
            const most = reachOf(content, actor, target);
            // From the other side, there is nobody to circle.
            const move = route.direct
                ? changeSpot(around, { least, most })
                : distance > most
                  ? route.direction
                  : STILL;
            return { move, aim, ...rival };
        }
        const isFar = distance > reachOf(content, actor, target);
        const away = { x: -direction.x, y: -direction.y };
        const move = distance < least ? away : isFar ? route.direction : STILL;
        return { move, aim, ...(skill >= 0 && { skill }), ...rival };
    };

/**
 * Uses a skill that isn't an attack as soon as it can, whoever's turn it is, facing its nearest opponent. Otherwise
 * it does what `think` says.
 */
export const takeCareFirst =
    (skill: SkillName, think: Think): Think =>
    (world, content, actor, ground, role) => {
        const isDue = isReady(content, actor, skill) && hasNeeds(content, actor, skill);
        const way = isDue ? findWay(world, content, actor, ground) : undefined;
        if (!way) return think(world, content, actor, ground, role);
        const index = getActorDef(content, actor).skills.indexOf(skill);
        return { move: STILL, aim: { ...way.target.position }, skill: index };
    };

/** How far away a friend may be to hide behind. */
const FRIEND_DISTANCE = 14;

/**
 * Stays behind the closest friend of another kind, and uses its first skill when one is in range.
 * Without friends, it only keeps its distance.
 */
export const hideBehindFriends = (gap: number): Think => {
    const flee = keepDistance(FRIEND_DISTANCE);
    return (world, content, actor, ground) => {
        const { team, skills } = getActorDef(content, actor);
        let friend: Actor | undefined;
        for (const other of world.actors) {
            if (other.kind === actor.kind || other.asleep || other.health <= 0) continue;
            if (getActorDef(content, other).team !== team || other.pen !== actor.pen) continue;
            const distance = between(actor, other);
            if (distance < (friend ? between(actor, friend) : FRIEND_DISTANCE)) friend = other;
        }
        if (!friend) {
            const alone = flee(world, content, actor, ground);
            return alone && { move: alone.move, aim: alone.aim };
        }
        const way = findWay(world, content, actor, ground);
        if (!way) return undefined;
        if (!getLine(way.route)) return follow(actor, way.route);

        const { position } = friend;
        const threat = way.target.position;
        const depth = Math.max(0.01, between(friend, way.target));
        const back = (gap + getRadius(content, friend)) / depth;
        const x = position.x + (position.x - threat.x) * back - actor.position.x;
        const y = position.y + (position.y - threat.y) * back - actor.position.y;
        const distance = Math.hypot(x, y);
        const name = skills[0];
        const canCast =
            name !== undefined &&
            isReady(content, actor, name) &&
            between(actor, friend) <= getSkillDef(content, name).area.range;
        return {
            move: distance > 0.4 ? { x: x / distance, y: y / distance } : STILL,
            aim: { ...position },
            ...(canCast && { skill: 0 }),
        };
    };
};

/** Whether someone wakes with another one of their team: whoever is near, or all of a pen and nobody else. */
const wakesWith = (actor: Actor, other: Actor): boolean =>
    actor.pen === other.pen && (actor.pen !== undefined || between(actor, other) <= PACK_DISTANCE);

/**
 * Wakes monsters that were hurt or have a player nearby, along with the rest of their pack. Returns them all. Those in a
 * pen sleep on beside a player, until one of them is hit, which `struck` says.
 */
export function wakeMonsters(
    world: World,
    content: Content,
    ground: Ground,
    struck: ReadonlySet<number> = new Set(),
): Actor[] {
    const sleeping = world.actors.filter(({ asleep }) => asleep);
    if (sleeping.length === 0) return [];
    /** By team, as everyone in it has the same. */
    const opponents = new Map<ActorDef['team'], Actor[]>();
    const woken = sleeping.filter((actor) => {
        const { wakeDistance = WAKE_DISTANCE, team } = getActorDef(content, actor);
        const radius = getRadius(content, actor);
        if (actor.health < getMaxHealth(content, actor)) return true;
        if (actor.pen !== undefined) return struck.has(actor.pen);
        const against = opponents.get(team) ?? findOpponents(world, content, actor);
        opponents.set(team, against);
        return against.some((other) => {
            if (between(actor, other) > wakeDistance) return false;
            const noticed = wakeDistance * Math.max(0, 1 - getStats(content, other).stealth);
            if (between(actor, other) > noticed) return false;
            // Not through walls, but across water and low things.
            const route = ground.route(actor.position, other.position, radius);
            const line = route && (route.inSight ?? route);
            return line !== undefined && line.distance <= noticed;
        });
    });
    for (const actor of woken) {
        for (const other of sleeping) {
            if (wakesWith(actor, other)) other.asleep = false;
        }
    }
    return sleeping.filter(({ asleep }) => !asleep);
}
