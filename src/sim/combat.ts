import type { Area } from './area.ts';
import { touches } from './area.ts';
import {
    getDamageTaken,
    getMaxHealth,
    getMissChance,
    getMoveFactor,
    getRadius,
    getStamina,
    isHeavy,
} from './actorStats.ts';
import { giveBuff } from './buffs.ts';
import { TICK_RATE, toTicks } from './config.ts';
import { refresh } from './actorFields.ts';
import type { AttackKind, Content } from './content.ts';
import { knock } from './knocks.ts';
import type { SetBack } from './setBacks.ts';
import { setBack } from './setBacks.ts';
import { getActorDef } from './content.ts';
import type { SimEvent } from './events.ts';
import type { Ground } from './ground.ts';
import type { Healing, Mending } from './healing.ts';
import { amountOf } from './healing.ts';
import { findRollEnd } from './movement.ts';
import { getNextFloat } from './rng.ts';
import type { Landing } from './sharedHits.ts';
import { defend, passDefences } from './defences.ts';
import type { DamageAmounts, DamageMix, DamageType } from './stats.ts';
import { getHarm, getMainType } from './stats.ts';
import { interrupt, findOpponents, isDodging } from './skills.ts';
import { createSight, isTakenAlong } from './playerSight.ts';
import { createTrust } from './trust.ts';
import type { WeaponTurn } from './weaponTurns.ts';
import type { Actor, Vec2, World } from './world.ts';

/** The part of a push that moves someone heavy, unless they say otherwise. */
const HEAVY_PUSH = 0.5;
/** How long a player may take to answer before the server decides for them. */
export const VERDICT_SECONDS = 0.5;

/** What became of an attack: only one that landed did anything. */
export type Hit =
    | { landed: true; amount: number }
    /** `evaded` if it got to them, and evasion took all of it or it missed. Something that goes on must not hit them again. */
    | { landed: false; amount: 0; evaded?: true };

/** A player's answer to an `incoming` event: where they were when they saw it land. */
export interface Verdict {
    hitId: number;
    position: Vec2;
}

/** A player claimed to be somewhere else than the simulation had them. */
export interface Disagreement {
    tick: number;
    actor: number;
    distance: number;
}

export interface Attack {
    source: number;
    target: Actor;
    amount: number;
    /**
     * What the amount is made of, as shares that add up to 1. Physical if missing. What heals of it does
     * nothing to the target, see `getHarm`, which it hits all the same.
     */
    types?: DamageMix;
    /** Already included in the amount. Its `boost` may decide it instead. */
    critical?: boolean;
    /** Only lands if the target touches this, and its middle sees them, see `isWithin`. Without it, it always lands. */
    area?: Area;
    /** Leaves no effects of its types behind, such as a strike that an effect set off itself. */
    quiet?: boolean;
    /**
     * How much more of the statuses of its types it builds up, as a share: 0.5 for half as much more.
     * Adds up with the buildup of whoever deals it.
     */
    buildUp?: number;
    /** The use of a skill that it belongs to, if whoever deals it used that themselves. */
    swing?: Swing;
    /** See `SimEvent`. */
    hand?: WeaponTurn;
    /** See `SimEvent`. */
    shots?: number;
    /** See `SimEvent`. */
    attack?: AttackKind;
    /** The part of the usual way that it knocks them, see `SkillDef.knockback`. */
    knockback?: number;
    /** Its source picks up whoever it lands on. The player it is about foresees that. */
    picksUp?: true;
    /** What it came from, if not a skill. `item` is whatever a reaction deals, see `Reactions`, and `shared` a hit on someone else, see `sharedHits.ts`. */
    cause?: 'strike' | 'item' | 'shared';
    /** See `SimEvent`. */
    from?: number;
    /** See `SimEvent`. */
    unforeseen?: true;
    /**
     * Already through the target's defences, such as a share of a hit that was: no damage taken,
     * evasion, armor, resistance or barrier counts again, and none of them wears down.
     */
    defended?: boolean;
    /**
     * Asked once as it gets to them, before anything takes from it: what to multiply it by, and whether
     * that makes it critical. For what only a hit that lands gets and uses up, and for what goes by
     * the target as the hit finds it.
     */
    boost?: () => Boost;
}

/** One use of a skill, which all of its hits share. */
export interface Swing {
    hasHit: boolean;
}

/** What a hit gets as it lands, see `Attack.boost`. */
export interface Boost {
    factor: number;
    critical: boolean;
    /** Damage on top, which the factor doesn't multiply. */
    added?: DamageAmounts;
}

/** Damage that someone took, and from whom. */
type Dealt = Pick<Attack, 'amount' | 'source' | 'cause'>;

/** Who hears about what happens in combat. */
export interface CombatHost {
    emit: (event: SimEvent) => void;
    /** Someone took a hit, which may have killed them. */
    onHit?: (actor: Actor, hit: Dealt) => void;
    /**
     * Someone took a hit and lives, and this much of each type got past their evasion, armor, resistances
     * and barrier, as an amount and as a share of the whole hit. Damage types leave their effects
     * through this. `buildUp` is the hit's own, see `Attack.buildUp`.
     */
    onTypes?: (
        actor: Actor,
        source: number,
        parts: Partial<Record<DamageType, TypePart>>,
        buildUp?: number,
    ) => void;
    /** An ally was healed by a hit's alignment, by this much of each type, also at full health. */
    onMended?: (
        actor: Actor,
        source: number,
        parts: Partial<Record<DamageType, TypePart>>,
        buildUp?: number,
    ) => void;
    /** Someone lost health and lives. */
    onHurt?: (actor: Actor, hit: Dealt) => void;
    /**
     * Someone landed a hit. After the death of whoever it killed, and otherwise before its types
     * leave their effects, so either way it finds the target as the hit found it.
     */
    onLanded?: (attack: Attack, amount: number, landing: Landing) => void;
    /** An attack is about to take this much from its target. Returns how much of that it already took, see `sharedHits.ts`. */
    settle?: (attack: Attack, amount: number) => number;
    /** Someone's resistance against a type took this much of a hit. */
    onAbsorbed?: (actor: Actor, type: DamageType, amount: number) => void;
    /** Someone's barrier took this much of a hit. */
    onShielded?: (actor: Actor, hit: Dealt) => void;
    /** Someone died, who had these buffs. `killer` hurt them last. */
    onDeath?: (actor: Actor, had: Actor['buffs'], killer: number) => void;
    /** Someone's stamina ran out. */
    onBreak?: (actor: number) => void;
    /** Someone was swept off their feet, and moves by this much over these seconds. */
    onPushed?: (actor: Actor, by: Vec2, seconds: number) => void;
    /** A hit ended someone's dash. */
    onDashStopped?: (actor: Actor) => void;
    onDisagreement?: (disagreement: Disagreement) => void;
}

/** What a type dealt, and how much of a hit that was: 1 for a hit of only this type that nothing took any of. */
export interface TypePart {
    amount: number;
    share: number;
}

/** An attack, and whether it will miss, which is decided before anyone is asked, so that their client knows it as well. */
type Decided = Attack & { missed?: true };

interface Pending {
    hitId: number;
    attack: Decided;
    area: Area;
    expiresAt: number;
    onResult: (hit: Hit) => void;
}

const MISS: Hit = { landed: false, amount: 0 };
const EVADED: Hit = { landed: false, amount: 0, evaded: true };
const PHYSICAL: DamageMix = { physical: 1 };
/** Smaller differences are floating point noise. */
const SAME_PLACE = 0.001;

/** Damage with more of some types on top, and what it is made of then. */
function addDamage(
    amount: number,
    types: DamageMix,
    added: DamageAmounts = {},
): { amount: number; types: DamageMix } {
    const total = Object.values(added).reduce((sum, one) => sum + one, amount);
    if (total === amount || total <= 0) return { amount, types };
    const mix: Partial<Record<DamageType, number>> = {};
    for (const [type, share] of Object.entries(types) as [DamageType, number][])
        mix[type] = (share * amount) / total;
    for (const [type, one] of Object.entries(added) as [DamageType, number][])
        mix[type] = (mix[type] ?? 0) + one / total;
    return { amount: total, types: mix };
}

/**
 * Whether an attack on an area gets to someone who stands there: they touch it, and no wall is between them and
 * its middle. The server and every client go by this.
 */
export const isWithin = (
    ground: Pick<Ground, 'sees'>,
    area: Area,
    position: Vec2,
    radius: number,
): boolean => touches(area, position, radius) && ground.sees(area.position, position, radius);

/**
 * Deals damage. Players decide for themselves whether an attack touched them, because they saw it
 * land later than the server did. So attacks on them wait for a verdict.
 */
export function createCombat(
    content: Content,
    world: World,
    {
        emit,
        onHit,
        onTypes,
        onMended,
        onLanded,
        settle,
        onAbsorbed,
        onShielded,
        onHurt,
        onDeath,
        onBreak,
        onPushed,
        onDashStopped,
        onDisagreement,
    }: CombatHost,
    /** Says where walls are now, which stop attacks. */
    groundOf: (world: World) => Ground,
) {
    const judges = new Set<number>();
    const trust = createTrust();
    const sight = createSight(world, trust);
    let pending: Pending[] = [];
    let nextHitId = 1;

    const radiusOf = (actor: Actor) => getRadius(content, actor);
    const isInvulnerable = (actor: Actor) =>
        actor.invulnerable ?? getActorDef(content, actor).invulnerable ?? false;
    const loseHealth = (actor: Actor, amount: number) => {
        if (isInvulnerable(actor)) return;
        const least = getActorDef(content, actor).neverDies ? Math.min(1, actor.health) : 0;
        actor.health = Math.max(least, actor.health - amount);
    };
    const heal = (target: Actor, healing: Healing) => {
        if (target.health <= 0) return;
        target.health = Math.min(getMaxHealth(content, target), target.health + amountOf(healing));
    };

    /** Only skills miss. What burns, reflects or strikes by itself needs no aim. */
    const decideMiss = (attack: Attack): Decided => {
        const from = attack.cause ? undefined : world.actors.find(({ id }) => id === attack.source);
        const chance = from ? getMissChance(content, from) : 0;
        // Without a chance nothing is rolled, so that fights go on as they always did.
        return chance > 0 && getNextFloat(world.rng) < chance
            ? { ...attack, missed: true }
            : attack;
    };

    const apply = (attack: Decided, hitId?: number): Hit => {
        const { source, target, amount: baseAmount, quiet = false, defended = false } = attack;
        if (target.health <= 0) return MISS;
        if (attack.missed) {
            emit({
                ...{ type: 'evade', source, target: target.id, amount: baseAmount, missed: true },
                ...(hitId !== undefined && { hitId }),
            });
            return EVADED;
        }
        const boost = attack.boost?.() ?? { factor: 1, critical: attack.critical ?? false };
        const { critical } = boost;
        const { amount: whole, types: mix } = addDamage(
            baseAmount * boost.factor,
            attack.types ?? PHYSICAL,
            boost.added,
        );
        const { types, share: harm } = getHarm(mix);
        const boosted = whole * harm;
        const landed = { ...attack, critical, types };
        const landing: Landing = { whole: boosted, had: target.buffs };
        const taken = defended ? boosted : boosted * getDamageTaken(content, target);
        const from = world.actors.find(({ id }) => id === source);
        const result = defended
            ? passDefences(taken, types)
            : defend(content, world, target, taken, types, from);
        const { dealt, evaded, shielded, resisted, resistedByType, mainType, broken, parts } =
            result;
        if (result.isEvaded) {
            // It never touched them, so nothing goes by it but what is seen and heard.
            emit({
                ...{ type: 'evade', source, target: target.id, amount: evaded },
                ...(hitId !== undefined && { hitId }),
            });
            return EVADED;
        }
        const amount = dealt - (settle?.(attack, dealt - shielded) ?? 0);
        loseHealth(target, amount - shielded);
        const isDeadly = target.health === 0;
        const { attack: kind } = attack;
        if (!isDeadly) interrupt(content, target);
        const cut = { lost: amount - shielded, attack: kind };
        const { reels, stopsDash }: SetBack =
            isDeadly || attack.cause ? {} : setBack(content, target, cut, world.handling?.setBack);
        // Before it is told where they go, as whoever still dashes isn't knocked.
        const knocked =
            kind && from && !isDeadly && !attack.cause
                ? knock(content, target, from, { kind, ...attack }, world.handling?.knock)
                : undefined;
        emit({
            type: 'hit',
            source,
            target: target.id,
            amount,
            damageType: mainType,
            ...(evaded > 0 && { evaded }),
            ...(shielded > 0 && { shielded }),
            ...(resisted > 0 && { resisted }),
            ...(critical && { critical }),
            ...(hitId !== undefined && { hitId }),
            ...(attack.cause && { cause: attack.cause }),
            ...(attack.from !== undefined && { from: attack.from }),
            ...(attack.unforeseen && { unforeseen: true as const }),
            ...(attack.hand !== undefined && { hand: attack.hand }),
            ...(attack.shots !== undefined && { shots: attack.shots }),
            ...(kind && { attack: kind }),
            ...(knocked && { knock: knocked }),
            ...(reels !== undefined && { reels }),
        });
        if (stopsDash) onDashStopped?.(target);
        for (const damageType of broken) emit({ type: 'shatter', actor: target.id, damageType });
        for (const [type, part] of Object.entries(resistedByType) as [DamageType, number][])
            if (part > 0) onAbsorbed?.(target, type, part);
        if (shielded > 0) onShielded?.(target, { amount: shielded, source });
        onHit?.(target, { amount, source, ...(attack.cause && { cause: attack.cause }) });
        if (isDeadly) die(target, source);
        // What reacted to the hit may have killed them first.
        if (target.health === 0) onLanded?.(landed, amount, landing);
        else {
            onHurt?.(target, { amount, source });
            // Before the types leave their effects, so that it sees the target as it was hit. What
            // it does may kill, and then there is no one left for them.
            onLanded?.(landed, amount, landing);
            // What the barrier takes doesn't reach the body.
            const through = dealt > 0 ? 1 - shielded / dealt : 0;
            if (!quiet && through > 0 && target.health > 0) {
                const reached = Object.fromEntries(
                    Object.entries(parts).map(([type, part]) => {
                        const share = taken > 0 ? (part * through * harm) / taken : 0;
                        return [type, { amount: part * through, share }];
                    }),
                );
                onTypes?.(target, source, reached, attack.buildUp);
            }
        }
        return { landed: true, amount };
    };

    const die = (actor: Actor, killer: number) => {
        const { id, kind, position, buffs } = actor;
        refresh(actor, 'death');
        actor.respawnIn = toTicks(getActorDef(content, actor).respawnTime ?? 0);
        emit({ type: 'death', actor: id, kind, position: { ...position } });
        forget(id);
        onDeath?.(actor, buffs, killer);
    };

    /** Everything still on its way to this actor misses. */
    const forget = (id: number) => {
        const theirs = pending.filter(({ attack }) => attack.target.id === id);
        pending = pending.filter(({ attack }) => attack.target.id !== id);
        for (const { onResult } of theirs) onResult(MISS);
    };

    /** Whether an attack on an area gets to someone, where its attacker sees them. */
    const isReached = (area: Area, target: Actor, attacker: number) =>
        isWithin(groundOf(world), area, sight.positionOf(target, attacker), radiusOf(target));
    const isHittable = (area: Area, target: Actor, attacker: number) =>
        !isDodging(content, target) && isReached(area, target, attacker);

    const decide = ({ attack, area, hitId, onResult }: Pending, position: Vec2) => {
        const { target } = attack;
        const landed =
            !isDodging(content, target) &&
            isWithin(groundOf(world), area, position, radiusOf(target));
        onResult(landed ? apply(attack, hitId) : MISS);
    };

    return {
        /** From now on, this actor answers for itself. */
        addJudge: (id: number) => judges.add(id),

        forget,

        /** Call when an actor leaves the world. */
        remove(id: number): void {
            judges.delete(id);
            trust.forget(id);
            sight.forget(id);
            forget(id);
        },

        /** A player says which tick was on their screen. */
        see: (player: number, tick: number) => sight.see(player, tick),
        /** Where an actor was on a player's screen. */
        positionOf: (actor: Actor, viewer: number) => sight.positionOf(actor, viewer),

        /** Call at the end of every tick. */
        endTick(): void {
            sight.record();
            trust.recover();
        },

        /** See `Ground.findStop`. */
        findStop: (from: Vec2, to: Vec2) => groundOf(world).findStop(from, to),
        /** See `findRollEnd` in `movement.ts`. */
        findRollEnd: (from: Vec2, to: Vec2, radius: number) =>
            findRollEnd(groundOf(world), from, to, radius),
        /** See `Ground.isWalled`. */
        isWalled: (position: Vec2) => groundOf(world).isWalled(position),
        /** Whether no wall is between a place and someone, where a viewer sees them, or else where they are. */
        sees: (from: Vec2, actor: Actor, viewer = actor.id) =>
            groundOf(world).sees(from, sight.positionOf(actor, viewer), radiusOf(actor)),
        /** See `Ground.sees`. */
        hasSight: (from: Vec2, position: Vec2, radius: number) =>
            groundOf(world).sees(from, position, radius),
        isReached,

        /** Opponents that an attack on the area gets to, and players close enough that it might. */
        targetsIn(user: Actor, area: Area): Actor[] {
            return findOpponents(world, content, user).filter((target) => {
                if (!judges.has(target.id)) return isHittable(area, target, user.id);
                const { moveSpeed } = getActorDef(content, target);
                // Their client may hear of either in that time.
                const fastest = Math.max(
                    1,
                    getMoveFactor(content, target, 'heard'),
                    getMoveFactor(content, target, 'now'),
                );
                const reach = moveSpeed * fastest * VERDICT_SECONDS;
                const { position, facing } = area;
                const wide = { position, facing, range: area.range + reach, arc: Math.PI * 2 };
                return touches(wide, target.position, radiusOf(target));
            });
        },

        /**
         * Opponents touching the area where the user sees them, players too, and whatever is in between: for
         * what goes on to ask how it gets to them.
         */
        touchedBy: (user: Actor, area: Area): Actor[] =>
            findOpponents(world, content, user).filter(
                (target) =>
                    !isDodging(content, target) &&
                    touches(area, sight.positionOf(target, user.id), radiusOf(target)),
            ),

        /** Returns the result, or undefined if it has to wait. It then goes to `onResult`. */
        attack(asked: Attack, onResult: (hit: Hit) => void): Hit | undefined {
            const { source, target, amount, area } = asked;
            if (target.health <= 0 || !world.actors.includes(target)) return MISS;
            if (!area) return apply(decideMiss(asked));
            if (!judges.has(target.id)) {
                return isHittable(area, target, source) ? apply(decideMiss(asked)) : MISS;
            }
            const attack = decideMiss(asked);
            const hitId = nextHitId++;
            const expiresAt = world.tick + toTicks(VERDICT_SECONDS);
            pending.push({ hitId, attack, area, expiresAt, onResult });
            const damageType = getMainType(attack.types ?? PHYSICAL);
            emit({
                ...{ type: 'incoming', hitId, source, target: target.id, amount, damageType, area },
                ...(attack.picksUp && { picksUp: attack.picksUp }),
                ...(attack.missed && { missed: attack.missed }),
            });
            return undefined;
        },

        /**
         * Moves someone by this much over time, and stops what they were about to do. Someone heavy
         * only moves a part of the way and goes on with it, but it wears down their stamina. Returns
         * whether it swept them off their feet, which is never true for someone heavy. A push that
         * takes a tick or less, also 0 seconds, moves them all the way in one tick.
         */
        push(target: Actor, by: Vec2, seconds: number, interrupts = true): boolean {
            if (target.health <= 0) return false;
            if (getActorDef(content, target).fixed) return false;
            const heavy = isHeavy(content, target);
            const ticks = toTicks(seconds);
            const { pushedBy = HEAVY_PUSH } = getActorDef(content, target);
            const pace = ((heavy ? pushedBy : 1) * TICK_RATE) / ticks;
            target.drag = { velocity: { x: by.x * pace, y: by.y * pace }, ticksLeft: ticks };
            if (!heavy) {
                if (interrupts && target.action && !target.action.executed) target.action = null;
                onPushed?.(target, by, seconds);
                return true;
            }
            const stamina = getStamina(content, target);
            // Someone broken can't be broken further.
            if (!stamina || stamina.broken in target.buffs) return false;
            target.stamina = (target.stamina ?? stamina.amount) - Math.hypot(by.x, by.y);
            if (target.stamina > 0) return false;
            delete target.stamina;
            target.action = null;
            giveBuff(content, target, stamina.broken, target.id);
            onBreak?.(target.id);
            return false;
        },

        /** Call once per tick. */
        regainStamina(actor: Actor): void {
            if (actor.stamina === undefined) return;
            const { amount = 0, regainedPerSecond = 0 } = getStamina(content, actor) ?? {};
            actor.stamina += regainedPerSecond / TICK_RATE;
            if (actor.stamina >= amount) delete actor.stamina;
        },

        /** Takes health without hitting, so nothing reacts to it as to a blow. */
        wear(target: Actor, amount: number, source: number): void {
            if (target.health <= 0) return;
            loseHealth(target, amount);
            if (target.health === 0) die(target, source);
            else onHurt?.(target, { amount, source });
        },

        heal,

        /**
         * Heals an ally with what a hit does to them instead, see `countMendings`, which leaves its status.
         * It never hits them, so it can do nothing else.
         */
        mend(
            target: Actor,
            mendings: readonly Mending[],
            {
                source,
                critical,
                buildUp,
                unforeseen,
            }: Pick<Attack, 'source' | 'critical' | 'buildUp' | 'unforeseen'>,
        ): void {
            if (target.health <= 0) return;
            for (const { type, share, healing } of mendings) {
                const before = target.health;
                heal(target, healing);
                emit({
                    ...{ type: 'heal', source, target: target.id, damageType: type },
                    amount: target.health - before,
                    ...(critical && { critical }),
                    ...(unforeseen && { unforeseen }),
                });
                const part = { amount: amountOf(healing), share };
                onMended?.(target, source, { [type]: part }, buildUp);
            }
        },

        judge(actor: Actor, { hitId, position }: Verdict): void {
            const asked = pending.find((hit) => hit.hitId === hitId && hit.attack.target === actor);
            if (!asked) return;
            pending = pending.filter((hit) => hit !== asked);
            const distance = Math.hypot(
                position.x - actor.position.x,
                position.y - actor.position.y,
            );
            if (distance <= SAME_PLACE) {
                decide(asked, position);
                return;
            }
            // Whoever is taken along is a moment behind on their own screen, and claims nothing by that, also right after.
            if (sight.wasTakenTo(actor.id, position)) {
                decide(asked, position);
                return;
            }
            if (!isTakenAlong(actor))
                onDisagreement?.({ tick: world.tick, actor: actor.id, distance });
            decide(asked, trust.spend(actor.id, distance) ? position : actor.position);
        },

        /** Decides for players who took too long. Not answering is not a way to dodge. */
        expire(): void {
            const late = pending.filter(({ expiresAt }) => expiresAt <= world.tick);
            pending = pending.filter(({ expiresAt }) => expiresAt > world.tick);
            for (const hit of late) decide(hit, hit.attack.target.position);
        },
    };
}

export type Combat = ReturnType<typeof createCombat>;
