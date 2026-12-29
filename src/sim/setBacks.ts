import { getMaxHealth, getSkillSpeed, isBoss, isHeavy } from './actorStats.ts';
import { getTrackingSpeed, HOLD_SECONDS } from './aiming.ts';
import { TICK_RATE } from './config.ts';
import type { AttackKind, Content } from './content.ts';
import { getSkillDef, isPlayer } from './content.ts';
import type { Action } from './skills.ts';
import type { Actor } from './world.ts';

// What a hit does to what a monster is doing, by the share of its health that it took. It is no loss of control, so
// composure has no part in it.
// - A small one sets an attack back that it winds up, so that it lands later, or slows its dash.
// - A hard one breaks the attack or the dash off.
// - Whoever has no attack to go on with reels: they neither walk nor begin one for a moment.

export interface SetBackRules {
    /** Seconds for each tenth of its health that a hit takes, by which attack of a weapon it is. All others count as light. */
    light: number;
    heavy: number;
    /** The share of its health that a hit has to take, or nothing is set back. */
    from: number;
    /** The part of any of it that someone heavy still feels, such as a rare. Bosses never do. */
    onHeavy: number;
    /** The longest that anyone reels, in seconds, from a hit that takes half of their health or more. */
    reels: number;
    /** The share of its health that a hit has to take to break off an attack or a dash. With 1, none does. */
    breaks: number;
}
export const SET_BACK: Readonly<SetBackRules> = {
    light: 0.3,
    heavy: 0.45,
    from: 0.03,
    onHeavy: 0.6,
    reels: 0.8,
    breaks: 1 / 3,
};
/** The share of their health that has someone reel at all, for this part of the longest, and the one for all of it. */
const REELS = { from: 0.05, least: 1 / 8, most: 0.5 };
/** Nobody reels again for this long afterwards, in seconds, and for a part of how long they did. */
const REEL_PAUSE = { seconds: 0.5, part: 0.5 };
/** What a hit that all but breaks off a dash leaves of its speed, and the least that all of them do. */
const SLOWED = { most: 0.5, least: 0.4 };

/** How someone reels, or that they did just now. */
export interface Reel {
    /** The share of their health that the hardest hit took, as they felt it. Only a harder one adds to it. */
    readonly share: number;
    /** Ticks that they still reel, or below 0, since they stopped. */
    readonly left: number;
}

/** What came of a hit. */
export interface SetBack {
    /** How long they reel from it, in seconds. */
    reels?: number;
    /** Whether it ended a dash, whose skill still has to be told. */
    stopsDash?: true;
}

const isDash = (content: Content, { executed, skill }: Action): boolean =>
    executed && getSkillDef(content, skill).carries?.by === 'dash';

/** Whether someone is at an attack that a hard hit can still break off: before it lands, on a dash, or between the shots of a volley. */
const isBusy = (content: Content, actor: Actor, action: Action): boolean =>
    !action.executed || isDash(content, action) || getTrackingSpeed(content, actor) !== undefined;

/** How long a hit has someone reel, in ticks. */
function getReelTicks(share: number, { reels }: SetBackRules): number {
    if (share < REELS.from) return 0;
    const part = Math.min(1, (share - REELS.from) / (REELS.most - REELS.from));
    return Math.round((REELS.least + (1 - REELS.least) * part) * reels * TICK_RATE);
}

/**
 * Someone lost this much health to a hit and lives. Everything about it is decided here, so that it comes to one of the
 * three. After they reeled, only a harder hit does it again until a pause is over, and that one waits for an attack that
 * they have begun by then. So they always get to attack, whoever hits them.
 */
export function setBack(
    content: Content,
    actor: Actor,
    { lost, attack = 'light' }: { lost: number; attack?: AttackKind | undefined },
    tuned: Partial<SetBackRules> | undefined,
): SetBack {
    if (isPlayer(content, actor) || isBoss(content, actor)) return {};
    const rules = { ...SET_BACK, ...tuned };
    const share = lost / getMaxHealth(content, actor);
    const felt = share * (isHeavy(content, actor) ? rules.onHeavy : 1);
    const { action, reel } = actor;
    const isNew = !reel || felt > reel.share;
    const isAtIt = action !== null && isBusy(content, actor, action);
    const isBroken = isAtIt && isNew && rules.breaks < 1 && felt >= rules.breaks;
    if (isAtIt && !isBroken) {
        if (isDash(content, action)) slowDash(action, felt, rules);
        else if (action.executed) return {};
        else if (share >= rules.from) holdUp(content, actor, action, felt * 10 * rules[attack]);
        return {};
    }
    const stopsDash = isBroken && isDash(content, action);
    if (isBroken) actor.action = null;
    const ticks = getReelTicks(felt, rules);
    const before = reel ? getReelTicks(reel.share, rules) : 0;
    if (isNew && (ticks > 0 || isBroken))
        actor.reel = { share: felt, left: Math.max(0, reel?.left ?? 0) + ticks - before };
    const left = isNew ? (actor.reel?.left ?? 0) : 0;
    // Or they would slide on from a dash, also from one that was just over.
    if (left > 0 || isBroken) actor.velocity = { x: 0, y: 0 };
    return {
        ...(left > 0 && { reels: left / TICK_RATE }),
        ...(stopsDash && { stopsDash }),
    };
}

/** Whoever dashes loses a part of their speed for the rest of the way. */
function slowDash(action: Action, felt: number, { reels, breaks }: SetBackRules): void {
    // The two are switched off together.
    if (reels <= 0 || felt < REELS.from) return;
    const kept = 1 - SLOWED.most * Math.min(1, felt / breaks);
    action.slowed = Math.max(SLOWED.least, (action.slowed ?? 1) * kept);
}

/**
 * What they wind up goes back by this much time, but all hits together never by more than it takes, or it might never
 * come. For the last moment before it lands nothing holds it up any more, as whoever steps out of it goes by when it was
 * about to.
 */
function holdUp(content: Content, actor: Actor, action: Action, seconds: number): void {
    const windup = getSkillDef(content, action.skill).windup * TICK_RATE;
    const pace = getSkillSpeed(content, actor, 'heard', action.skill);
    if (windup - action.elapsed <= HOLD_SECONDS * TICK_RATE * pace) return;
    const { setBack: before = 0 } = action;
    const by = Math.min(seconds * TICK_RATE * pace, action.elapsed, windup - before);
    if (by <= 0) return;
    action.elapsed -= by;
    action.setBack = before + by;
}

export const isReeling = ({ reel }: Pick<Actor, 'reel'>): boolean => (reel?.left ?? 0) > 0;

/** Lets a tick pass for someone who reels, or did just now. The pause waits for an attack that they are at. */
export function passReel(
    content: Content,
    actor: Actor,
    tuned: Partial<SetBackRules> | undefined,
): void {
    const { reel, action } = actor;
    if (!reel) return;
    if (reel.left <= 0 && action !== null && isBusy(content, actor, action)) return;
    const left = reel.left - 1;
    const reeled = getReelTicks(reel.share, { ...SET_BACK, ...tuned });
    if (left <= -(REEL_PAUSE.seconds * TICK_RATE + REEL_PAUSE.part * reeled)) delete actor.reel;
    else actor.reel = { ...reel, left };
}
