import { getMoveFactor, getSkillSpeed } from './actorStats.ts';
import { isHeld } from './buffs.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { Ground } from './ground.ts';
import { asHeard } from './heardBuffs.ts';
import { slide } from './movement.ts';
import type { Actor, ActorInput, Vec2 } from './world.ts';

// The short step that players take into each attack of a weapon, and back from each shot of a gun, on top of how they walk. Clients
// replay it.

export interface StepRules {
    /** How far they step with each kind of attack, in metres. */
    light: number;
    heavy: number;
    /** From 0, always towards their aim, to 1, wherever they are walking. Whoever stands still steps towards their aim. */
    walking: number;
    /** How far each kind of shot pushes them back who don't walk, in metres. */
    lightBack: number;
    heavyBack: number;
}
/** Small enough to be felt rather than seen. */
export const STRIKE_STEP: Readonly<StepRules> = {
    ...{ light: 0.15, heavy: 0.2, walking: 1 },
    ...{ lightBack: 0.15, heavyBack: 0.2 },
};
/** How long before the blow it begins, and how long it takes, in seconds of the attack. */
const LEAD = 0.09;
const SECONDS = 0.16;
/** How long a shot pushes, in seconds of the attack. It begins with the shot, and is fastest then. */
const PUSH_SECONDS = 0.14;
/** Nobody steps closer to their aim than this, in metres, or they would walk through whoever they hit. */
const CLOSEST = 1.3;

/** The part of the step that is done after this part of its time: slow at both ends. */
const ease = (part: number): number => {
    const time = Math.min(1, Math.max(0, part));
    return time * time * (3 - 2 * time);
};

const easeOut = (part: number): number => 1 - (1 - Math.min(1, Math.max(0, part))) ** 2;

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

/**
 * Takes someone a tick further on the step of the attack that they are at, if it has one. Whoever is held in place takes none.
 * Whether they walked is known before, as a step is none, see `updatePace`.
 */
export function takeStrikeStep(
    content: Content,
    actor: Actor,
    input: Partial<Pick<ActorInput, 'move' | 'aim'>> | undefined,
    ground: Ground,
): void {
    const { action } = actor;
    if (!action) return;
    const { attack, steps, windup } = getSkillDef(content, action.skill);
    if (
        !steps ||
        !attack ||
        getMoveFactor(content, actor, 'heard') === 0 ||
        isHeld(content, asHeard(actor))
    )
        return;
    const rules = { ...STRIKE_STEP, ...ground.handling?.step };
    const pace = getSkillSpeed(content, actor, 'heard', action.skill);
    /** How much of a step that begins and ends then, in seconds of the attack, is done in this tick. */
    const getPart = (begins: number, seconds: number, eased: typeof ease) => {
        const at = (elapsed: number) => eased((elapsed / TICK_RATE - begins) / seconds);
        return at(action.elapsed) - at(action.elapsed - pace);
    };
    const { move, aim } = input ?? {};
    let way: Vec2;
    let part: number;
    if (steps === 'in') {
        way = findWay(
            actor,
            { ...(move && { move }), ...(aim && { aim }) },
            rules[attack],
            rules.walking,
        );
        part = getPart(windup - LEAD, SECONDS, ease);
    } else {
        if (move && (move.x !== 0 || move.y !== 0)) return;
        const metres = attack === 'light' ? rules.lightBack : rules.heavyBack;
        way = { x: -Math.cos(actor.facing) * metres, y: -Math.sin(actor.facing) * metres };
        part = getPart(windup, PUSH_SECONDS, easeOut);
    }
    if (part <= 0) return;
    // Not their own speed, or they would slide on.
    const body = { position: actor.position, velocity: { x: 0, y: 0 } };
    slide(body, { x: way.x * part, y: way.y * part }, getActorDef(content, actor).radius, ground);
}
