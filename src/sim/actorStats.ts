import type { CountedBuffs, Paced } from './heardBuffs.ts';
import { countBuffs } from './heardBuffs.ts';
import type { SkillName } from './names.ts';
import type { Content, StaminaDef } from './content.ts';
import { getActorDef, getBuffDef, getSkillDef } from './content.ts';
import { getPointShare } from './statPoints.ts';
import type { VesselDef } from './vfx.ts';
import { getMaxHealthFrom, getStats, getWeaponSpeed, usesWeapons } from './stats.ts';
import { getTurn } from './weaponTurns.ts';
import type { Actor, ActorIdentity, Handling } from './world.ts';

// What an actor's numbers come to, with everything its buffs change.

/** What its size and weight go by. */
type Embodied = ActorIdentity & Pick<Actor, 'buffs'>;

/** The part of a slow that works on someone heavy. */
const HEAVY_SLOW = 0.4;

/** What buffs change about how someone walks and uses skills, which their client replays. */
type PaceFactor = 'moveFactor' | 'skillSpeed';
/** Everything else that they multiply. */
type Factor = 'size' | 'damageTaken' | 'damageDealt' | 'warnedDealt';

/** Multiplies what its buffs say, once for every stack. Whoever asks about its pace has to say which of them count. */
function multiply(content: Content, actor: Paced, name: PaceFactor): number;
function multiply(content: Content, actor: Pick<Actor, 'buffs'>, name: Factor): number;
function multiply(
    content: Content,
    { buffs }: Pick<Actor, 'buffs'>,
    factorName: PaceFactor | Factor,
): number {
    let product = 1;
    for (const name in buffs) {
        const factor = getBuffDef(content, name)[factorName];
        if (factor !== undefined) product *= factor ** (buffs[name]?.stacks ?? 1);
    }
    return product;
}

export const getMaxHealth = (
    content: Content,
    actor: Embodied &
        Partial<Pick<Actor, 'inventory' | 'health' | 'pace' | 'inGroup' | 'experience'>>,
): number => getMaxHealthFrom(content, actor, getStats(content, actor));

/** How large it is, compared with others of its kind. */
export const getSize = (content: Content, actor: Pick<Actor, 'buffs'>): number =>
    multiply(content, actor, 'size');

export const getRadius = (content: Content, actor: Embodied): number =>
    getActorDef(content, actor).radius * getSize(content, actor);

/** Whether it is one of those that a rift ends with, who have a title. */
export const isBoss = (content: Content, actor: Embodied): boolean =>
    getActorDef(content, actor).title !== undefined;

/** Whether it resists being pushed, see `ActorDef.heavy`. */
export function isHeavy(content: Content, actor: Embodied): boolean {
    if (getActorDef(content, actor).heavy) return true;
    for (const name in actor.buffs) if (getBuffDef(content, name).heavy) return true;
    return false;
}

/** The largest there is, if several things give it stamina. */
export function getStamina(content: Content, actor: Actor): StaminaDef | undefined {
    let { stamina } = getActorDef(content, actor);
    for (const name in actor.buffs) {
        const other = getBuffDef(content, name).stamina;
        if (!other) continue;
        const amount = other.amount * (actor.buffs[name]?.stacks ?? 1);
        if (amount > (stamina?.amount ?? 0)) stamina = { ...other, amount };
    }
    return stamina;
}

/** How much faster or slower its buffs and its move speed make it move. */
export function getMoveFactor(content: Content, actor: Actor, counted: CountedBuffs): number {
    const paced = countBuffs(actor, counted);
    const factor = multiply(content, paced, 'moveFactor');
    const buffs = factor < 1 && isHeavy(content, paced) ? 1 - (1 - factor) * HEAVY_SLOW : factor;
    return buffs * Math.max(0.1, 1 + getStats(content, paced).movementSpeed);
}

/** The part of a chance to miss that those have who are heavy, as their attacks are few and meant to be dodged. */
const HEAVY_MISSES = 0.5;

/** The chance that a hit of their skills misses, from 0 to 1. Each thing that makes them miss has a chance of its own. */
export function getMissChance(content: Content, actor: Embodied): number {
    let hits = 1;
    const part = isHeavy(content, actor) ? HEAVY_MISSES : 1;
    for (const name in actor.buffs) hits *= 1 - (getBuffDef(content, name).misses ?? 0) * part;
    return 1 - hits;
}

/** How much of what its class spends it can have. Undefined for those who spend nothing. */
export function getVesselSize(content: Content, actor: Actor): number | undefined {
    const { vessel } = getActorDef(content, actor);
    return vessel && vessel.full + getStats(content, actor).resourceLimit;
}

/** How much of that it has. */
export const getVesselAmount = (
    { buffs: wanted }: VesselDef,
    { buffs }: Pick<Actor, 'buffs'>,
): number => wanted.reduce((sum, name) => sum + (buffs[name]?.stacks ?? 0), 0);

/** How fast it walks while it uses a skill with this `SkillDef.moveFactor`, compared with its usual speed. */
export function getCastPace(
    content: Content,
    actor: Actor,
    counted: CountedBuffs,
    moveFactor: number,
): number {
    if (moveFactor >= 1) return moveFactor;
    const { castSlowReduced } = getStats(content, countBuffs(actor, counted));
    const gone = Math.min(1, Math.max(0, castSlowReduced));
    return 1 - (1 - moveFactor) * (1 - gone);
}

/**
 * How fast it can walk right now, compared with its kind's usual speed: with what it wears and has on it, and while
 * it uses a skill.
 */
export function getWalkPace(
    content: Content,
    actor: Actor,
    counted: CountedBuffs,
    { attackPace }: Pick<Handling, 'attackPace'> = {},
): number {
    if (isStunned(content, actor)) return 0;
    const skill = actor.action && getSkillDef(content, actor.action.skill);
    const asked = skill?.attack && attackPace?.[skill.attack];
    const pace = skill ? getCastPace(content, actor, counted, asked ?? skill.moveFactor) : 1;
    return pace * getMoveFactor(content, actor, counted);
}

/**
 * How fast it uses a skill, which those that use weapons also go by the speed of, see `usesWeapons`: that of the one
 * whose turn it is by now, if the skill goes by a single one.
 */
export function getSkillSpeed(
    content: Content,
    actor: Actor,
    counted: CountedBuffs,
    skill?: SkillName,
): number {
    const paced = countBuffs(actor, counted);
    const buffs = multiply(content, paced, 'skillSpeed');
    const haste = 1 + getPointShare(content, paced, getStats(content, paced).haste);
    const isSwung = skill !== undefined && usesWeapons(content, skill);
    const weapon = isSwung ? getWeaponSpeed(content, paced, skill, getTurn(actor)) : 1;
    return buffs * Math.max(0.1, haste) * weapon;
}

/** How fast its cooldowns recover, compared with usual. */
export function getCooldownRate(content: Content, actor: Actor, counted: CountedBuffs): number {
    const paced = countBuffs(actor, counted);
    return Math.max(0.1, 1 + getPointShare(content, paced, getStats(content, paced).tempo));
}

export const getDamageTaken = (content: Content, actor: Actor): number =>
    multiply(content, actor, 'damageTaken');

/** With a skill, what only counts for some of them is in it. */
export const getDamageDealt = (
    content: Content,
    actor: Pick<Actor, 'buffs'>,
    skill?: SkillName,
): number => {
    const dealt = multiply(content, actor, 'damageDealt');
    const isWarned = skill !== undefined && getSkillDef(content, skill).isWarned === true;
    return isWarned ? dealt * multiply(content, actor, 'warnedDealt') : dealt;
};

export function isStunned(content: Content, actor: Actor): boolean {
    for (const name in actor.buffs) if (getBuffDef(content, name).stuns) return true;
    return false;
}

/** What to call someone: by their own name if they have one, as characters do. */
export const getName = (content: Content, actor: Actor): string =>
    actor.name ?? getActorDef(content, actor).name ?? actor.kind;

/** The name of someone important enough to show it to everyone nearby. */
export function getTitle(content: Content, actor: Actor): string | undefined {
    const { buffs, label } = actor;
    const { title } = getActorDef(content, actor);
    if (title !== undefined) return title;
    for (const name in buffs) if (getBuffDef(content, name).titled) return label;
    return undefined;
}
