import { getSkillSpeed } from './actorStats.ts';
import { TICK_RATE } from './config.ts';
import type { AttackKind, Content } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { Ground } from './ground.ts';
import { slide } from './movement.ts';
import type { Actor, ActorInput, Vec2 } from './world.ts';

// The short step that players take into each blow of a melee weapon, on top of how they walk. Clients replay it.

export interface StepRules {
    /** How far they step with each kind of attack, in metres. */
    light: number;
    heavy: number;
    /** From 0, always towards their aim, to 1, wherever they are walking. Whoever stands still steps towards their aim. */
    walking: number;
}
export const STRIKE_STEP: Readonly<StepRules> = { light: 0.35, heavy: 0.7, walking: 1 };
/** How long before the blow it begins, and how long it takes, in seconds of the attack. */
const LEAD = 0.09;
const SECONDS = 0.16;
/** Nobody steps closer to their aim than this, in metres, or they would walk through whoever they hit. */
const CLOSEST = 1.3;

/** The part of the step that is done after this part of its time: slow at both ends. */
const ease = (part: number): number => {
    const time = Math.min(1, Math.max(0, part));
    return time * time * (3 - 2 * time);
};

/** Which way they step, as a vector of this length at most. */
function findWay(
    { position, facing }: Actor,
    { move, aim }: Partial<Pick<ActorInput, 'move' | 'aim'>>,
    metres: number,
    walking: number,
): Vec2 {
    const far = aim ? Math.hypot(aim.x - position.x, aim.y - position.y) : Infinity;
    const ahead = Math.min(metres, Math.max(0, far - CLOSEST));
    const pace = move ? Math.hypot(move.x, move.y) : 0;
    const share = pace > 0 ? walking : 0;
    const [x, y] = move && pace > 0 ? [move.x / pace, move.y / pace] : [0, 0];
    return {
        x: Math.cos(facing) * ahead * (1 - share) + x * metres * share,
        y: Math.sin(facing) * ahead * (1 - share) + y * metres * share,
    };
}

/** Takes someone a tick further on the step of the attack that they are at, if it has one. */
export function takeStrikeStep(
    content: Content,
    actor: Actor,
    input: Partial<Pick<ActorInput, 'move' | 'aim'>> | undefined,
    ground: Ground,
): void {
    const { action } = actor;
    if (!action) return;
    const { attack, stepsIn, windup } = getSkillDef(content, action.skill);
    if (!stepsIn || !attack) return;
    const kind: AttackKind = attack;
    const { walking, ...metres } = { ...STRIKE_STEP, ...ground.handling?.step };
    const begins = (windup - LEAD) * TICK_RATE;
    const ticks = SECONDS * TICK_RATE;
    const pace = getSkillSpeed(content, actor, action.skill);
    const part =
        ease((action.elapsed - begins) / ticks) - ease((action.elapsed - pace - begins) / ticks);
    if (part <= 0) return;
    const way = findWay(actor, input ?? {}, metres[kind], walking);
    // Not their own speed, or they would slide on.
    const body = { position: actor.position, velocity: { x: 0, y: 0 } };
    slide(body, { x: way.x * part, y: way.y * part }, getActorDef(content, actor).radius, ground);
}
