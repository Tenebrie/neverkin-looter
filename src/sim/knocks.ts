import { getSkillSpeed, isBoss, isHeavy } from './actorStats.ts';
import { HOLD_SECONDS } from './aiming.ts';
import { TICK_RATE } from './config.ts';
import type { AttackKind, Content } from './content.ts';
import { getActorDef, getSkillDef, isPlayer } from './content.ts';
import type { Ground } from './ground.ts';
import { slide } from './movement.ts';
import { getCarriesNow } from './skills.ts';
import type { Actor, Vec2 } from './world.ts';

// What an attack with a weapon does to where a monster stands: it knocks it a little further away. It walks and winds up
// all the while, so it is no push of a skill, see `Combat.push`, which goes before it, and composure has no part in it.

export interface KnockRules {
    /** How far a hit of each kind of attack knocks someone, in metres. */
    light: number;
    heavy: number;
    /** The part of it that someone heavy still feels, such as a rare. Bosses never do. */
    onHeavy: number;
}
export const KNOCK: Readonly<KnockRules> = { light: 0.3, heavy: 0.7, onHeavy: 1 / 3 };
/** How long each one takes. */
const KNOCK_TICKS = 12;
/** Hits at about the same moment get no further than this many alone. */
const MOST = 1.5;

/** One hit's part in how far someone is knocked. Several go on side by side. */
export interface Knock {
    readonly by: Vec2;
    readonly ticks: number;
}

/** The part of its way that a knock has come after so many ticks: fast at first, and then slower. */
export const getKnockPart = (ticks: number): number =>
    1 - (1 - Math.min(1, Math.max(0, ticks / KNOCK_TICKS))) ** 2;

/**
 * Whether an attack is about to land that it warns of, with its area around it. That stays where it is by then, as
 * whoever steps out goes by it.
 */
function isAboutToLand(content: Content, actor: Actor): boolean {
    const { action } = actor;
    if (!action) return false;
    const { windup, carries, isWarned = false } = getSkillDef(content, action.skill);
    // Whoever charges stays on their way.
    if (action.executed) return carries !== undefined;
    const left =
        (windup * TICK_RATE - action.elapsed) /
        getSkillSpeed(content, actor, 'heard', action.skill);
    return isWarned && left < HOLD_SECONDS * TICK_RATE + KNOCK_TICKS;
}

/** How much further whoever is run past goes out of the way than along with it. */
const ASIDE = 2;

/** Which way a hit sends someone: away from its user, or out of their way if they are dashing past. */
function findWay(content: Content, { id, position }: Actor, from: Actor): Vec2 | undefined {
    const [x, y] = [position.x - from.position.x, position.y - from.position.y];
    const far = Math.hypot(x, y);
    if (getCarriesNow(content, from)?.by !== 'dash')
        return far < 0.001 ? undefined : { x: x / far, y: y / far };
    const heading = from.action?.heading ?? from.facing;
    const [ahead, up] = [Math.cos(heading), Math.sin(heading)];
    const side = ahead * y - up * x;
    // Those right in the middle go to either side.
    const aside = ASIDE * (Math.abs(side) > 0.05 ? Math.sign(side) : id % 2 === 0 ? 1 : -1);
    const long = Math.hypot(1, ASIDE);
    return { x: (ahead - up * aside) / long, y: (up + ahead * aside) / long };
}

/** Knocks someone away from whoever hit them. Returns how far they go, unless they stay where they are. */
export function knock(
    content: Content,
    actor: Actor,
    from: Actor,
    { kind, knockback = 1 }: { kind: AttackKind; knockback?: number | undefined },
    tuned: Partial<KnockRules> | undefined,
): Vec2 | undefined {
    if (isPlayer(content, actor) || isBoss(content, actor)) return undefined;
    const { fixed, pushedBy } = getActorDef(content, actor);
    if (fixed || pushedBy === 0 || isAboutToLand(content, actor)) return undefined;
    const rules = { ...KNOCK, ...tuned };
    const far = rules[kind] * knockback * (isHeavy(content, actor) ? rules.onHeavy : 1);
    const way = findWay(content, actor, from);
    const { knocks = [] } = actor;
    const gone = knocks.reduce((sum, { by }) => sum + Math.hypot(by.x, by.y), 0);
    const goes = Math.min(far, far * MOST - gone);
    if (goes <= 0 || !way) return undefined;
    const by = { x: way.x * goes, y: way.y * goes };
    actor.knocks = [...knocks, { by, ticks: 0 }];
    return { ...by };
}

/** Lets a tick pass for someone who was knocked. They stop at anything solid. */
export function passKnocks(content: Content, actor: Actor, ground: Ground): void {
    const { knocks } = actor;
    if (!knocks) return;
    delete actor.knocks;
    // What a skill does to them goes first, and a mount takes them along.
    if (actor.drag || actor.carriedBy !== undefined || actor.ridesOn !== undefined) return;
    const by = { x: 0, y: 0 };
    const left = knocks.flatMap((one) => {
        const part = getKnockPart(one.ticks + 1) - getKnockPart(one.ticks);
        by.x += one.by.x * part;
        by.y += one.by.y * part;
        return one.ticks + 1 < KNOCK_TICKS ? [{ ...one, ticks: one.ticks + 1 }] : [];
    });
    // Not their own speed, as their feet have no part in it.
    const body = { position: actor.position, velocity: { x: 0, y: 0 } };
    slide(body, by, getActorDef(content, actor).radius, ground);
    if (left.length > 0) actor.knocks = left;
}
