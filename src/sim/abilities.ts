import type { Area } from './area.ts';
import { touches } from './area.ts';
import { getDamageDealt, getMaxHealth, getRadius } from './actorStats.ts';
import { giveBuff, isHeld, releaseActor, takeBuff } from './buffs.ts';
import type { Combat, Hit } from './combat.ts';
import { TICK_RATE, toTicks } from './config.ts';
import type { Content, SkillValues } from './content.ts';
import { getActorDef, getBuffDef, getSkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { hashToFloat } from './rng.ts';
import { getTargetState } from './affixes.ts';
import type { Stats } from './stats.ts';
import {
    getAfterDodgeStats,
    getAgainstStats,
    getIncrease,
    getNextHitStats,
    getSkillMix,
    getSkillValues,
    getStats,
} from './stats.ts';
import type { Action } from './skills.ts';
import type { Actor, Traits, Vec2, World } from './world.ts';

/**
 * What skill code in content can see and do. Skills may only await what this returns. Anything
 * else would continue at an unpredictable moment, so using the context after that throws.
 */
export interface SkillContext<Values extends SkillValues = SkillValues> {
    readonly user: Readonly<Actor>;
    /** How many stacks of each buff the user had when the skill took effect, before using them up. */
    readonly stacks: Readonly<Record<string, number>>;
    /** The skill's numbers, see `SkillDef.values`. */
    readonly values: Values;
    /** The ground position aimed at, see `SkillDef.followsAim`. Can be any distance away. */
    readonly aim: Readonly<Vec2>;
    /**
     * Opponents the skill's area may be touching. Players decide for themselves whether it did, so
     * only the result of `damage` is certain.
     */
    targets(): Actor[];
    /**
     * Lands if the target touches the skill's area, where it was when the skill took effect. With
     * `direct` it always lands, such as for a curse or a chain. Await it only if you need the result.
     * `buildUp` is how much more of its statuses the hit builds up, see `Attack.buildUp`.
     */
    damage(
        target: Actor,
        amount: number,
        options?: { direct?: boolean; buildUp?: number },
    ): PromiseLike<Hit>;
    /**
     * Damages every opponent touching a circle, or a circle around an actor. Everyone sees it. Here
     * and in `telegraph`, `variant` picks one of `SkillVfx.variants`. `buildUp` is as in `damage`.
     */
    explode(
        center: Vec2 | Actor,
        radius: number,
        amount: number,
        options?: { variant?: string; buildUp?: number },
    ): PromiseLike<(Hit & { target: Actor })[]>;
    heal(target: Actor, amount: number): void;
    /** Adds an actor, who is awake right away. */
    summon(kind: string, position: Vec2, traits?: Traits): void;
    /** From 0 to 1. Goes by what client and server agree on. */
    random(): number;
    /** Takes the user from the rift to the town. They can return to the same spot. */
    goHome(): void;
    /**
     * Warns that something is about to happen in a circle, and continues when it should. Given an
     * actor, the warning moves along with it. With `from`, something flies there from that point.
     */
    telegraph(
        center: Vec2 | Actor,
        radius: number,
        seconds: number,
        options?: { from?: Vec2; variant?: string },
    ): Promise<void>;
    /** Everyone on the user's team who touches a circle, also the user. */
    friends(point: Vec2, radius: number): Actor[];
    /** Opponents touching a circle, where the user saw them. The closest come first. */
    opponents(point: Vec2, radius: number): Actor[];
    /** Looks like an explosion, but does nothing. */
    show(center: Vec2, radius: number, options?: { variant?: string }): void;
    /**
     * Gives someone a buff, or another stack of it. `healing` is given back over the time it lasts,
     * on top of what is still to come.
     */
    give(target: Actor, buff: string, options?: { stacks?: number; healing?: number }): void;
    takeFrom(target: Actor, buff: string): void;
    /** Whether a buff is a condition, see `BuffDef.condition`. */
    readonly isCondition: (buff: string) => boolean;
    /** Whether whoever has a buff can't do anything, see `BuffDef.stuns`. */
    readonly isStun: (buff: string) => boolean;
    /** The most health someone can have. */
    maxHealthOf(target: Actor): number;
    /** Whether a buff holds them in place, see `BuffDef.holds`. */
    isHeld(target: Actor): boolean;
    /** Takes away every buff that holds them in place. */
    release(target: Actor): void;
    /**
     * Pushes someone by this much. It interrupts what they were about to do, unless told not to. If
     * they are heavy, they move half as far and go on, but it wears down their stamina. Returns
     * whether it swept them off their feet. In 0 seconds or less, they move all the way at once.
     */
    push(target: Actor, by: Vec2, seconds: number, options?: { interrupts?: boolean }): boolean;
    /** Pulls someone towards a point, and lets go just before it. Otherwise the same as `push`. */
    drag(target: Actor, to: Vec2, seconds: number): void;
    /** Continues when the target dies, or after this many seconds if it doesn't. */
    untilDeath(target: Actor, seconds: number): Promise<void>;
    /** Whether the user is still in the middle of this use of the skill. */
    isInUse(): boolean;
    /** Ends this use of the skill early, if it goes on. Its cooldown starts over. */
    endUse(): void;
    /** Continues after this many seconds. Never continues if the user dies first. */
    wait(seconds: number): Promise<void>;
}

/** One use of a skill, from taking effect until its code has finished. */
interface Ability {
    id: number;
    skill: string;
    user: Actor;
    /** The exact time its code has reached, in ticks. Waiting counts from here. */
    now: number;
    outlivesUser: boolean;
    cancelled: boolean;
    /** The user's, as of this use. */
    luck: number;
    /** How often it has attacked each target so far. */
    attacks: Map<number, number>;
    /** How many random numbers it has used. */
    rolls: number;
    /** Set when its user used it after a dodge, see `AffixDef.afterDodge`. */
    afterDodge?: UsedAfterDodge;
    /**
     * Its user used it, rather than a buff that cast it. Only then do its hits get what a single
     * hit can, see `land`.
     */
    used: boolean;
    /** The part that it deals and heals, see `BuffDef.castsOnDeath`. */
    share: number;
}

/** What a dodge readied: a stronger hit, which the first hit to land after it uses up. */
interface Readied {
    spent: boolean;
}

/** A use of a skill after a dodge. */
interface UsedAfterDodge {
    readied: Readied;
    /** Its user's turns since the dodge, when it took effect. Both client and server count them. */
    turns: number;
    /** Its `now` then. */
    from: number;
}

/** What skill code can do to the world, apart from combat. */
interface Doors {
    goHome: (user: Actor) => void;
    summon: (kind: string, position: Vec2, traits?: Traits) => void;
}

interface Waiting {
    ability: Ability;
    at: number;
    /** Continues early if this actor dies. */
    target?: Actor;
    resume: () => void;
}

const TINY = 1e-6;
/** How close to its goal someone is dragged, in world units. */
const DRAG_GAP = 0.6;

/** A cancelled ability awaits this, and so never continues. */
const never = <T>() => new Promise<T>(() => {});

/**
 * Runs skill code. The engine owns every promise that code can await, so it decides when and in
 * which order abilities continue, and whether they do at all.
 */
export function createAbilities(
    content: Content,
    world: World,
    combat: Combat,
    emit: (event: SimEvent) => void,
    { goHome, summon }: Doors,
    onError: (error: unknown) => void,
    /**
     * Must resolve only after all code that can continue has done so. Leave it out to merely predict
     * abilities, where exact order doesn't matter.
     */
    settle?: () => Promise<unknown>,
) {
    const running = new Set<Ability>();
    /** What each actor's last dodge readied. */
    const readied = new WeakMap<Actor, Readied>();
    let waiting: Waiting[] = [];
    /** Skills set off by something else than their user, for as soon as it is safe to run them. */
    let queued: {
        user: Actor;
        skill: string;
        buffs: Actor['buffs'];
        share: number;
        at?: Vec2 | undefined;
    }[] = [];
    let nextId = 1;
    /** The only ability whose code may be running. */
    let active: Ability | undefined;

    const createContext = (
        ability: Ability,
        skillArea: Area,
        aim: Vec2,
        buffs: Actor['buffs'],
    ): SkillContext => {
        const { user, skill } = ability;
        const unforeseen = !ability.used && ({ unforeseen: true } as const);

        /** False if the ability was cancelled while its code was still running. */
        const mayAct = () => {
            if (settle && active !== ability) {
                throw new Error(
                    'A skill used its context after awaiting something from outside it',
                );
            }
            return !ability.cancelled;
        };

        /**
         * Depends only on what client and server agree on, so that both get the same result. Rolled
         * as the attack is made, and compared with its precision as it lands.
         */
        const rollCritical = (target: number): number => {
            const count = ability.attacks.get(target) ?? 0;
            ability.attacks.set(target, count + 1);
            return hashToFloat(ability.luck, target, count);
        };

        const { lane } = getSkillDef(content, skill);
        const stats = getStats(content, user);
        const types = getSkillMix(content, user, skill);
        const increase = getIncrease(stats, lane, types);

        /**
         * The first hit to land after a dodge uses up what it readied, if it lands soon enough. It is
         * counted in the user's turns until the skill took effect, and in the skill's time after.
         */
        const addAfterDodge = (to: Stats): Stats => {
            const { afterDodge } = ability;
            if (!afterDodge || afterDodge.readied.spent) return to;
            const { readied, turns, from } = afterDodge;
            const seconds = (turns + ability.now - from) / TICK_RATE;
            const boosted = getAfterDodgeStats(content, user, to, seconds);
            if (!boosted) return to;
            readied.spent = true;
            return boosted;
        };

        /**
         * What only this hit gets, decided as it lands: what a dodge readied, what affixes add
         * against the target as it is then, and what buffs give the next hit. Whether it is critical
         * is decided after them, so that their precision and ferocity count. Skills that buffs cast
         * get none of them, and use none up.
         */
        const land = (target: Actor, roll: number) => () => {
            let hit = stats;
            if (ability.used) {
                hit = addAfterDodge(hit);
                const state = () => getTargetState(content, target);
                hit = getAgainstStats(content, user, hit, state) ?? hit;
                hit = getNextHitStats(content, user, hit, (buff) => takeBuff(user, buff)) ?? hit;
            }
            const critical = roll < hit.precision;
            const more =
                hit === stats || increase <= 0 ? 1 : getIncrease(hit, lane, types) / increase;
            return { factor: more * (critical ? 1 + hit.ferocity : 1), critical };
        };

        const attack = (target: Actor, baseAmount: number, area?: Area, buildUp?: number) =>
            new Promise<Hit>((resolve) => {
                const dealt = getDamageDealt(content, user) * ability.share;
                const amount = baseAmount * increase * dealt;
                const result = combat.attack(
                    {
                        source: user.id,
                        target,
                        amount,
                        types,
                        ...unforeseen,
                        ...(area && { area }),
                        ...(buildUp !== undefined && { buildUp }),
                        boost: land(target, rollCritical(target.id)),
                    },
                    (hit) => waiting.push({ ability, at: world.tick, resume: () => resolve(hit) }),
                );
                if (result) resolve(result);
            });

        const isInUse = () =>
            mayAct() && user.action?.skill === skill && user.luck === ability.luck;

        const wait = (seconds: number) =>
            new Promise<void>((resume) => {
                waiting.push({ ability, at: ability.now + seconds * TICK_RATE, resume });
            });

        return {
            user,
            stacks: Object.fromEntries(
                Object.entries(buffs).map(([name, buff]) => [name, buff.stacks]),
            ),
            // The weapon rolls once for each use, and two of them take turns.
            values: getSkillValues(
                content,
                user,
                skill,
                hashToFloat(ability.luck, -2),
                ability.luck,
            ),
            aim,
            targets: () => (mayAct() ? combat.targetsIn(user, skillArea) : []),
            friends(point, radius) {
                if (!mayAct()) return [];
                const { team } = getActorDef(content, user.kind);
                const area = { position: point, facing: 0, range: radius, arc: Math.PI * 2 };
                return world.actors.filter(
                    (actor) =>
                        actor.health > 0 &&
                        getActorDef(content, actor.kind).team === team &&
                        touches(area, actor.position, getRadius(content, actor)),
                );
            },
            opponents(point, radius) {
                if (!mayAct()) return [];
                const area = { position: point, facing: 0, range: radius, arc: Math.PI * 2 };
                const distanceTo = (target: Actor) => {
                    const { x, y } = combat.positionOf(target, user.id);
                    return Math.hypot(x - point.x, y - point.y);
                };
                return combat
                    .touchedBy(user, area)
                    .map((target) => ({ target, distance: distanceTo(target) }))
                    .sort((a, b) => a.distance - b.distance)
                    .map(({ target }) => target);
            },
            show(center, radius, { variant } = {}) {
                if (!mayAct()) return;
                const { id, kind } = user;
                const part = variant !== undefined && { variant };
                const position = { ...center };
                emit({
                    ...{ type: 'explosion', source: id, kind, skill, position, radius },
                    ...part,
                    ...unforeseen,
                });
            },
            damage(target, amount, { direct = false, buildUp } = {}) {
                if (!mayAct()) return never();
                return attack(target, amount, direct ? undefined : skillArea, buildUp);
            },
            explode(center, radius, amount, { variant, buildUp } = {}) {
                if (!mayAct()) return never();
                const { id, kind } = user;
                const isActor = 'id' in center;
                const shown = { ...(isActor ? center.position : center) };
                emit({
                    type: 'explosion',
                    source: id,
                    kind,
                    skill,
                    ...(variant !== undefined && { variant }),
                    ...unforeseen,
                    position: shown,
                    radius,
                });
                const position = { ...(isActor ? combat.positionOf(center, id) : center) };
                const area = { position, facing: 0, range: radius, arc: Math.PI * 2 };
                const targets = combat.targetsIn(user, area);
                return Promise.all(
                    targets.map((target) =>
                        attack(target, amount, area, buildUp).then((hit) => ({ ...hit, target })),
                    ),
                );
            },
            heal(target, amount) {
                if (mayAct()) combat.heal(target, amount * ability.share);
            },
            goHome() {
                if (mayAct()) goHome(user);
            },
            summon(kind, position, traits) {
                if (mayAct()) summon(kind, position, traits);
            },
            random: () => hashToFloat(ability.luck, user.id, -1, ability.rolls++),
            telegraph(center, radius, seconds, { from, variant } = {}) {
                if (!mayAct()) return never();
                const followed = 'id' in center ? center : undefined;
                emit({
                    type: 'telegraph',
                    source: user.id,
                    kind: user.kind,
                    skill,
                    ability: ability.id,
                    position: { ...(followed ? followed.position : (center as Vec2)) },
                    ...(followed && { follow: followed.id }),
                    ...(from && { from: { ...from } }),
                    ...(variant !== undefined && { variant }),
                    radius,
                    seconds,
                });
                return wait(seconds);
            },
            give(target, buff, options) {
                if (mayAct() && target.health > 0)
                    giveBuff(content, target, buff, user.id, options);
            },
            takeFrom(target, buff) {
                if (mayAct()) takeBuff(target, buff);
            },
            isCondition: (buff) => getBuffDef(content, buff).condition === true,
            isStun: (buff) => getBuffDef(content, buff).stuns === true,
            maxHealthOf: (target) => getMaxHealth(content, target),
            isHeld: (target) => isHeld(content, target),
            release(target) {
                if (mayAct()) releaseActor(content, target);
            },
            push: (target, by, seconds, { interrupts } = {}) =>
                mayAct() && combat.push(target, by, seconds, interrupts),
            drag(target, to, seconds) {
                if (!mayAct()) return;
                const [x, y] = [to.x - target.position.x, to.y - target.position.y];
                const distance = Math.hypot(x, y);
                if (distance <= DRAG_GAP) return;
                const part = (distance - DRAG_GAP) / distance;
                combat.push(target, { x: x * part, y: y * part }, seconds);
            },
            untilDeath(target, seconds) {
                if (!mayAct()) return never();
                return new Promise((resume) => {
                    waiting.push({
                        ability,
                        at: ability.now + seconds * TICK_RATE,
                        target,
                        resume,
                    });
                });
            },
            isInUse,
            endUse() {
                if (!isInUse()) return;
                user.action = null;
                const { cooldown } = getSkillDef(content, skill);
                if (cooldown) user.cooldowns[skill] = toTicks(cooldown);
            },
            wait: (seconds) => (mayAct() ? wait(seconds) : never()),
        };
    };

    /** Lets the active ability run until it waits or finishes. */
    const finishTurn = async () => {
        if (!active) return;
        await settle?.();
        active = undefined;
    };

    const begin = (
        user: Actor,
        { skill, aim }: Pick<Action, 'skill' | 'aim'>,
        {
            luck,
            buffs,
            ticksLate,
            used,
            share = 1,
        }: Pick<Actor, 'luck' | 'buffs'> & { ticksLate: number; used: boolean; share?: number },
        dodge?: Readied,
    ) => {
        const def = getSkillDef(content, skill);
        const { area, outlivesUser = false } = def;
        const { id, kind, position, facing } = user;
        emit({ type: 'skill', actor: id, kind, skill, position: { ...position }, facing });

        const ability: Ability = {
            id: nextId++,
            skill,
            user,
            now: world.tick - ticksLate,
            outlivesUser,
            cancelled: false,
            luck,
            attacks: new Map(),
            rolls: 0,
            used,
            share,
        };
        if (dodge && user.sinceDodge !== undefined)
            ability.afterDodge = { readied: dodge, turns: user.sinceDodge, from: ability.now };
        const placed = { ...area, position: { ...position }, facing };
        const ctx = createContext(ability, placed, { ...aim }, buffs);
        running.add(ability);
        active = ability;
        const run = async () => {
            await def.execute(ctx);
        };
        run()
            .catch(onError)
            .finally(() => running.delete(ability));
    };

    return {
        /**
         * Runs a skill up to its first await. Call `finishTurn` before anything else runs. A dodge
         * readies a hit for the skills used after it, see `AffixDef.afterDodge`.
         */
        start(user: Actor, action: Readonly<Action>, ticksLate: number): void {
            const { luck, buffs } = user;
            const isDodge = action.skill === getActorDef(content, user.kind).dodge;
            if (isDodge) readied.set(user, { spent: false });
            begin(
                user,
                action,
                { luck, buffs, ticksLate, used: true },
                isDodge ? undefined : readied.get(user),
            );
        },

        /**
         * Uses a skill on top of what its user is doing, the next time that abilities continue. Safe
         * to call at any moment, also in the middle of another ability. It deals and heals this share,
         * and is aimed at its user unless told where.
         */
        cast(
            user: Actor,
            skill: string,
            buffs: Actor['buffs'],
            { share = 1, at }: { share?: number; at?: Vec2 } = {},
        ): void {
            queued.push({ user, skill, buffs, share, at });
        },

        finishTurn,

        /** Continues every ability whose time has come, one by one. */
        async resume(): Promise<void> {
            const isDue = ({ at, target }: Waiting) =>
                at <= world.tick + TINY || (target !== undefined && target.health <= 0);
            const due = waiting.filter(isDue);
            waiting = waiting.filter((one) => !isDue(one));
            due.sort((a, b) => a.at - b.at);
            for (const { ability, at, resume } of due) {
                if (ability.cancelled) continue;
                ability.now = Math.min(at, world.tick);
                active = ability;
                resume();
                await finishTurn();
            }
            // What one sets off may set off more.
            for (let next = queued.shift(); next; next = queued.shift()) {
                const { user, skill, buffs, share, at } = next;
                // Their own luck is for the skills that clients predict.
                const aim = { ...(at ?? user.position) };
                const cast = { luck: world.tick, buffs, ticksLate: 0, used: false, share };
                begin(user, { skill, aim }, cast);
                await finishTurn();
            }
        },

        /** Stops what a dead or departed actor was doing. */
        cancel(user: number): void {
            for (const ability of running) {
                if (ability.user.id !== user || ability.outlivesUser) continue;
                ability.cancelled = true;
                running.delete(ability);
                emit({ type: 'cancel', source: user, ability: ability.id });
            }
            waiting = waiting.filter(({ ability }) => !ability.cancelled);
            queued = queued.filter(
                (one) => one.user.id !== user || getSkillDef(content, one.skill).outlivesUser,
            );
        },
    };
}
