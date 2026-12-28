import { getDamageDealt, getRadius } from './actorStats.ts';
import type { AuctionRole } from './ai.ts';
import { decide } from './buffs.ts';
import { SECONDS_PER_TICK, TICK_RATE, toTicks } from './config.ts';
import type { Content, SkillDef } from './content.ts';
import { getActorDef, getSkillDef, isPlayer } from './content.ts';
import type { Ground } from './ground.ts';
import type { SkillName } from './names.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import type { Action } from './skills.ts';
import { findOpponents, getMainSkill, getNextSkill } from './skills.ts';
import { getIncrease, getSkillMix, getSkillValues, getStats } from './stats.ts';
import type { Actor, ActorInput, World } from './world.ts';

// Enemies share an allowance of attacks for each player, which refills over time. Those who could attack
// bid for the next turn, and only the winner begins. So a crowd is a steady stream of attacks, not a burst.

/** What the auction goes by. All amounts are shares of a typical player's health. */
export interface AuctionDef {
    /** The health of a typical player at the level of this monster, before any defences. */
    getTypicalHealth: (monster: Pick<Actor, 'buffs'>) => number;
    /** What enemies may offer a player each second, for a few of them and for a crowd. It grows evenly in between. */
    perSecond: Readonly<Record<CrowdSize, number>>;
    /** How many enemies are few, and from how many on they are a crowd. */
    enemies: Readonly<Record<CrowdSize, number>>;
    /** How many seconds' worth of it can be saved up at most. */
    savedSeconds: number;
    /** After this many seconds without a turn, someone gets one, whatever bosses have used up. */
    longestPause: number;
    /** The share of what it deals that an attack costs which players are warned of, as they get out of most of them. */
    warnedCost: number;
}
type CrowdSize = 'few' | 'many';

/** Someone who may attack a player now. */
interface Turn {
    by: Actor;
    /** The player. */
    of: Actor;
    /** The tick after which it is over, whether they attacked or not. */
    until: number;
    /** What is kept back for it. Nothing, once it is paid for. */
    price: number;
    /** A charge has been paid for together with the attack that it ends in. */
    isPaid: boolean;
    /** Given after the longest pause, so no boss takes it away. */
    isOverdue: boolean;
}

/** What goes on around a player. */
interface Fight {
    /** What is left of the allowance. Below zero after something expensive. */
    left: number;
    perSecond: number;
    isOn: boolean;
    turns: Turn[];
    bids: Bid[];
    lastTurnAt: number;
    /** Until then, everyone without a turn moves like someone who waits. */
    crowdedUntil: number;
}

interface Bid {
    by: Actor;
    /** What they would use first. */
    skill: SkillName;
    /** How well they stand, up to 1. */
    standing: number;
}

/** What is known about an enemy. */
interface Bidder {
    /** The tick of its last attack, or when it joined. */
    since: number;
    /** The tick of the first of its bids in a row that lost. */
    losingSince?: number | undefined;
    /** The last tick in which it was in the middle of something. */
    busyAt: number;
    turn?: Turn | undefined;
    /** The player it is after. */
    target?: Actor | undefined;
    /** The tick in which it sets off, after it woke. */
    setsOffAt: number;
}

/** Enemies this close to a player count as being in their fight, in world units. */
const FIGHT_DISTANCE = 16;
/** Those who wake together set off within this many seconds. */
const WAKING_SECONDS = 0.5;
/** Whoever has a turn has to begin their attack within this many seconds. */
const TURN_SECONDS = 2;
/** After a charge, this many seconds are left for the attack that it was for. */
const AFTER_CHARGE = 1;
/** At least this many seconds are between two turns. */
const BETWEEN_TURNS = 0.08;
/** Shorter waits show nobody that they are waiting, or else they would take a step back and come again. */
const PATIENCE = 0.35;
/** For this long after someone waited, everybody moves as in a crowd. */
const CROWDED_SECONDS = 1.5;
/** The bid of someone who has just attacked, in seconds of waiting. */
const LEAST_WAIT = 0.25;
/** How much worse someone stands at the end of their range than right beside their target. */
const FAR_AWAY = 0.5;

const between = (a: Actor, b: Actor) =>
    Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);

/** What a skill deals in all to someone who stands where it goes, by the numbers that it declares. */
const getDeclaredDamage = (
    skill: SkillDef,
    values: Readonly<Record<string, number>> = skill.values ?? {},
): number => skill.dealsInAll?.(values) ?? values.damage ?? 0;

/** Whether a skill only takes its user to someone, for what they do next. */
const isCharge = (def: SkillDef): boolean =>
    def.carries !== undefined && getDeclaredDamage(def) <= 0;

/** Whether a skill hurts someone, or takes its user to where they do that. Anything else is free. */
export const isAttack = (content: Content, skill: SkillName): boolean => {
    const def = getSkillDef(content, skill);
    return def.carries !== undefined || getDeclaredDamage(def) > 0;
};

/**
 * What an attack costs: what it would deal, as a share of a typical player's health, and less if they are warned of it.
 * A charge deals nothing by itself, so it costs what its user's first skill does, which is then paid for.
 */
export function getAttackPrice(
    content: Content,
    auction: Pick<AuctionDef, 'getTypicalHealth' | 'warnedCost'>,
    actor: Actor,
    skill: SkillName,
): number {
    const { skills } = getActorDef(content, actor);
    const isFirst = skill === skills[0];
    const name = isCharge(getSkillDef(content, skill)) && !isFirst ? (skills[0] ?? skill) : skill;
    const declared = getDeclaredDamage(
        getSkillDef(content, name),
        getSkillValues(content, actor, name),
    );
    const mix = getSkillMix(content, actor, name, 0);
    const increase = getIncrease(content, actor, getStats(content, actor), mix);
    const dealt = declared * increase * getDamageDealt(content, actor);
    const isWarned = getSkillDef(content, name).isWarned === true;
    return (dealt * (isWarned ? auction.warnedCost : 1)) / auction.getTypicalHealth(actor);
}

/** One of these at random, each as likely as its weight says. */
function draw<T>(rng: Rng, options: readonly { value: T; weight: number }[]): T | undefined {
    const total = options.reduce((sum, { weight }) => sum + weight, 0);
    let left = getNextFloat(rng) * total;
    for (const { value, weight } of options) {
        left -= weight;
        if (left < 0) return value;
    }
    return options.at(-1)?.value;
}

/**
 * Decides who attacks when. Everything that actors do by themselves goes through its `decide`, so nobody
 * gets around it. It lives with the simulation, as abilities do, so a copied world starts without it.
 */
export function createAuction(content: Content, world: World) {
    const def = content.auction;
    // Of its own, so that whose turn it is changes nothing else, such as loot.
    const rng: Rng = { state: world.rng.state };
    let bidders = new WeakMap<Actor, Bidder>();
    let fights = new WeakMap<Actor, Fight>();

    const isOn = () => def !== undefined && world.auction !== 'off';
    const isEnemy = (actor: Actor) => getActorDef(content, actor).team === 'monsters';
    const isBoss = (actor: Actor) => getActorDef(content, actor).title !== undefined;
    const listPlayers = () =>
        world.actors.filter((actor) => actor.health > 0 && isPlayer(content, actor));

    const getBidder = (actor: Actor): Bidder => {
        const known = bidders.get(actor);
        if (known) return known;
        const { tick } = world;
        const added = { since: tick, busyAt: -Infinity, setsOffAt: tick };
        bidders.set(actor, added);
        return added;
    };
    const getFight = (player: Actor): Fight => {
        const known = fights.get(player);
        if (known) return known;
        const added: Fight = {
            ...{ left: 0, perSecond: 0, isOn: false, turns: [], bids: [] },
            ...{ lastTurnAt: world.tick, crowdedUntil: -Infinity },
        };
        fights.set(player, added);
        return added;
    };

    const getTurn = ({ turn }: Bidder): Turn | undefined =>
        turn && turn.until >= world.tick && turn.of.health > 0 ? turn : undefined;
    const isOver = (turn: Turn): boolean =>
        turn.by.health <= 0 || bidders.get(turn.by)?.turn !== turn || turn.until < world.tick;
    const getReserved = ({ turns }: Fight) => turns.reduce((sum, { price }) => sum + price, 0);
    /** What a fight can save up. More while someone is on their way with an expensive attack, or else nobody could attack meanwhile. */
    const getMost = ({ perSecond, turns }: Fight, savedSeconds: number) =>
        perSecond * savedSeconds + Math.max(0, ...turns.map(({ price }) => price));

    const findClosest = (actor: Actor, among: readonly Actor[]) => {
        let closest: { one: Actor; distance: number } | undefined;
        for (const one of among) {
            const distance = between(actor, one);
            if (distance < (closest?.distance ?? Infinity)) closest = { one, distance };
        }
        return closest;
    };

    /** Lets those who have just woken together set off one after another, the closest first. */
    const setOff = (woken: readonly Actor[], players: readonly Actor[]) => {
        const inOrder = woken
            .filter(isEnemy)
            .map((one) => ({ one, distance: findClosest(one, players)?.distance ?? 0 }))
            .sort((a, b) => a.distance - b.distance);
        for (const [index, { one }] of inOrder.entries()) {
            const after = (index / inOrder.length) * WAKING_SECONDS * TICK_RATE;
            getBidder(one).setsOffAt = world.tick + Math.round(after);
        }
    };

    /** Whom someone is about to attack: whom they say, or else whoever is closest to where they aim. */
    const findTarget = (actor: Actor, { against, aim }: Wish): Actor | undefined => {
        const opponents = findOpponents(world, content, actor);
        if (against !== undefined) return opponents.find(({ id }) => id === against);
        const distanceOf = ({ position }: Actor) =>
            Math.hypot(position.x - aim.x, position.y - aim.y);
        return opponents.sort((a, b) => distanceOf(a) - distanceOf(b))[0];
    };

    const getRole = (actor: Actor, bidder: Bidder): AuctionRole => {
        if (isBoss(actor)) return 'free';
        if (getTurn(bidder)) return 'called';
        const fight = bidder.target && fights.get(bidder.target);
        const isWaiting =
            fight !== undefined &&
            fight.crowdedUntil > world.tick &&
            !actor.action &&
            world.tick - bidder.busyAt > PATIENCE * TICK_RATE;
        return isWaiting ? 'waiting' : 'free';
    };

    const giveTurn = (fight: Fight, of: Actor, { by, skill }: Bid, isOverdue: boolean) => {
        if (!def) return;
        const turn: Turn = {
            ...{ by, of, isPaid: false, isOverdue },
            until: world.tick + toTicks(TURN_SECONDS),
            price: getAttackPrice(content, def, by, skill),
        };
        getBidder(by).turn = turn;
        fight.turns.push(turn);
        fight.lastTurnAt = world.tick;
    };

    return {
        /** Call at the start of a tick, with the monsters that have just woken. */
        open(woken: readonly Actor[]): void {
            if (!def || !isOn()) {
                bidders = new WeakMap();
                fights = new WeakMap();
                return;
            }
            const players = listPlayers();
            setOff(woken, players);
            const counts = new Map<Actor, number>();
            for (const actor of world.actors) {
                if (!isEnemy(actor) || actor.asleep || actor.health <= 0) continue;
                if (!getActorDef(content, actor).think) continue;
                const { one, distance } = findClosest(actor, players) ?? {};
                if (one && distance !== undefined && distance <= FIGHT_DISTANCE)
                    counts.set(one, (counts.get(one) ?? 0) + 1);
            }
            const { perSecond, enemies, savedSeconds } = def;
            for (const player of players) {
                const fight = getFight(player);
                const count = counts.get(player) ?? 0;
                const crowd = (count - enemies.few) / Math.max(1, enemies.many - enemies.few);
                const grown = Math.min(1, Math.max(0, crowd));
                fight.perSecond = perSecond.few + (perSecond.many - perSecond.few) * grown;
                if (count > 0 && !fight.isOn) fight.lastTurnAt = world.tick;
                fight.isOn = count > 0;
                for (const turn of fight.turns)
                    if (turn.until < world.tick && turn.by.health > 0) {
                        // Someone who can't get there would win every other turn too, so the wait counts for half.
                        const bidder = getBidder(turn.by);
                        if (bidder.turn === turn)
                            bidder.since = Math.round((bidder.since + world.tick) / 2);
                    }
                fight.turns = fight.turns.filter((turn) => !isOver(turn));
                fight.bids = [];
                // Every fight begins with nothing saved. What was owed still is.
                const most = fight.isOn ? getMost(fight, savedSeconds) : 0;
                fight.left = Math.min(most, fight.left + fight.perSecond * SECONDS_PER_TICK);
            }
        },

        /** What someone without input does this tick. They only attack a player if it is their turn. */
        decide(actor: Actor, ground: Ground): ActorInput | undefined {
            if (!isOn() || !isEnemy(actor)) return decide(world, content, actor, ground);
            const bidder = getBidder(actor);
            if (world.tick < bidder.setsOffAt) return undefined;
            if (actor.action) bidder.busyAt = world.tick;
            const wish = decide(world, content, actor, ground, getRole(actor, bidder));
            const name =
                wish?.skill === undefined ? undefined : getNextSkill(content, actor, wish.skill);
            const wantsAttack = name !== undefined && isAttack(content, name);
            if (!wish || !(wantsAttack || wish.against !== undefined)) {
                bidder.losingSince = undefined;
                // Whoever they had a turn for got away, so someone else may have it. One that is paid for stays theirs.
                if (!bidder.turn?.isPaid) bidder.turn = undefined;
                return wish;
            }
            const target = findTarget(actor, wish);
            bidder.target = target && isPlayer(content, target) ? target : undefined;
            if (!target || !bidder.target || isBoss(actor)) return wish;
            if (getTurn(bidder)?.of === target) return wish;
            const skill = name ?? getMainSkill(content, actor);
            if (skill !== undefined && !actor.action) {
                const { range } = getSkillDef(content, skill).area;
                const reach = range + getRadius(content, target);
                const standing = 1 - FAR_AWAY * Math.min(1, between(actor, target) / reach);
                getFight(target).bids.push({ by: actor, skill, standing });
            }
            if (!wantsAttack) return wish;
            const waiting = { ...wish };
            delete waiting.skill;
            return waiting;
        },

        /** Call after an actor's turn, with what it was doing before. Whoever began an attack pays for it. */
        settle(actor: Actor, before: Action | null): void {
            const { action } = actor;
            if (!def || !isOn() || !action || action === before || !isEnemy(actor)) return;
            const { skill } = action;
            if (!isAttack(content, skill)) return;
            const bidder = getBidder(actor);
            const { target } = bidder;
            const turn = getTurn(bidder);
            const { area, hitsAllAround, windup, recovery } = getSkillDef(content, skill);
            if (!turn?.isPaid) {
                const price = getAttackPrice(content, def, actor, skill);
                for (const player of listPlayers()) {
                    const reach = area.range + getRadius(content, player);
                    const isHit = hitsAllAround === true && between(actor, player) <= reach;
                    if (player !== target && !isHit) continue;
                    const fight = getFight(player);
                    fight.left -= price;
                    // Whoever is still on their way leaves the moment to the boss.
                    if (isBoss(actor))
                        for (const { by, isOverdue } of fight.turns)
                            if (!isOverdue) getBidder(by).turn = undefined;
                }
            }
            bidder.since = world.tick;
            bidder.losingSince = undefined;
            bidder.turn =
                target && isCharge(getSkillDef(content, skill))
                    ? {
                          ...{ by: actor, of: target, price: 0, isPaid: true, isOverdue: false },
                          until: world.tick + toTicks(windup + recovery + AFTER_CHARGE),
                      }
                    : undefined;
        },

        /** Call at the end of a tick, once everyone has bid. Whoever wins may begin in the next. */
        close(): void {
            if (!def || !isOn()) return;
            for (const player of listPlayers()) {
                const fight = getFight(player);
                const { tick } = world;
                fight.turns = fight.turns.filter((turn) => !isOver(turn));
                const bids = fight.bids.filter(({ by }) => by.health > 0);
                if (bids.length === 0) continue;
                const sinceLast = (tick - fight.lastTurnAt) * SECONDS_PER_TICK;
                const isDue = sinceLast >= def.longestPause && fight.turns.length === 0;
                const isAffordable =
                    fight.left - getReserved(fight) > 0 && sinceLast >= BETWEEN_TURNS;
                const winner =
                    isAffordable || isDue
                        ? draw(
                              rng,
                              bids.map((bid) => {
                                  const waited = (tick - getBidder(bid.by).since) / TICK_RATE;
                                  const weight = (LEAST_WAIT + waited) ** 3 * bid.standing;
                                  return { value: bid, weight };
                              }),
                          )
                        : undefined;
                if (winner) giveTurn(fight, player, winner, !isAffordable);
                for (const { by } of bids) {
                    if (by === winner?.by) continue;
                    const bidder = getBidder(by);
                    bidder.losingSince ??= tick;
                    if (tick - bidder.losingSince > PATIENCE * TICK_RATE)
                        fight.crowdedUntil = tick + CROWDED_SECONDS * TICK_RATE;
                }
            }
        },
    };
}

/** What someone who thinks for themselves wants to do. */
export interface Wish extends ActorInput {
    /** Whom it would attack right now or in a moment if it was its turn, by id. */
    against?: number;
}
