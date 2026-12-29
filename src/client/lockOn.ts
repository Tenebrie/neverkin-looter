import { getRadius } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { getSkillDef } from '../sim/content.ts';
import type { Actor, ActorIdentity, Vec2 } from '../sim/world.ts';
import { SLOTS } from './bindings.ts';
import type { LockOnView } from './render/renderer.ts';

/**
 * Every key and button of the skill bar, so that it works however skills are bound. Pressing one on
 * an opponent locks on to them while it is held.
 */
export const LOCK_ON_CODES: readonly string[] = SLOTS.flatMap(({ code, otherCodes = [] }) => [
    code,
    ...otherCodes,
]);

export interface LockOn {
    /**
     * Call once per frame, with whether a lock-on button is held, who the pointer is on, and everyone
     * as shown. Returns who is locked on to: the one the pointer was on when the button went down,
     * until it is released. When they die, it goes on to whoever the pointer is on, or finds next.
     */
    update(
        isHeld: boolean,
        pointedAt: Actor | undefined,
        actors: readonly Actor[],
    ): Actor | undefined;
}

/** Keeps the aim on an opponent in a fight, where the pointer would slip off them. */
export function createLockOn(): LockOn {
    let lockedId: number | undefined;
    let wasHeld = false;
    /** Whether this press has locked on to anyone. */
    let hasLocked = false;
    return {
        update(isHeld, pointedAt, actors) {
            if (isHeld && !wasHeld) lockedId = pointedAt?.id;
            if (isHeld && !wasHeld) hasLocked = lockedId !== undefined;
            if (!isHeld) lockedId = undefined;
            wasHeld = isHeld;
            const find = () => actors.find(({ id, health }) => id === lockedId && health > 0);
            const locked = find();
            if (locked) return locked;
            // A press that started on nobody finds nobody later either.
            lockedId = isHeld && hasLocked ? pointedAt?.id : undefined;
            return find();
        },
    };
}

/**
 * Whether a skill carries someone wherever they aim. Then only the pointer steers it: whoever they aimed at may be
 * pushed along in front of them, and they would never turn away.
 */
export function isSteering(content: Content, { action }: Pick<Actor, 'action'>): boolean {
    const carries = action?.executed ? getSkillDef(content, action.skill).carries : undefined;
    return carries?.by === 'dash' && carries.steering !== 'none' && carries.steering.by === 'aim';
}

/** Around an opponent that one aims at, and under them. Lamps in rifts are amber and blue instead. */
export const OPPONENT_COLOR = 0xff5040;

/** The mark under whoever is locked on to. `color` tells friend from enemy, and `age` is in seconds. */
export function describeLockOn(
    content: Content,
    locked: ActorIdentity & Pick<Actor, 'buffs' | 'position'>,
    color: number,
    age: number,
): LockOnView {
    return {
        position: { ...locked.position },
        radius: getRadius(content, locked),
        age,
        color,
    };
}

/** How long the mark takes to shrink and fade once the lock ends, in seconds. */
export const LOCK_OFF_SECONDS = 0.18;

/**
 * The mark under whoever we are locked on to, from one frame to the next. It closes in when the
 * lock begins, and shrinks and fades where they were when it ends. `time` is in seconds.
 */
export function createLockOnMark(content: Content) {
    let lockedId: number | undefined;
    let since = 0;
    let last: { view: LockOnView; endedAt?: number } | undefined;
    return {
        update(
            locked: (ActorIdentity & Pick<Actor, 'id' | 'buffs' | 'position'>) | undefined,
            color: number,
            time: number,
        ): LockOnView | undefined {
            if (locked) {
                if (locked.id !== lockedId) [lockedId, since] = [locked.id, time];
                // The world's time can be set back, and nothing is younger than new.
                since = Math.min(since, time);
                last = { view: describeLockOn(content, locked, color, time - since) };
                return last.view;
            }
            lockedId = undefined;
            if (!last) return undefined;
            last.endedAt = Math.min(last.endedAt ?? time, time);
            const fade = (time - last.endedAt) / LOCK_OFF_SECONDS;
            if (fade >= 1) {
                last = undefined;
                return undefined;
            }
            return { ...last.view, age: last.view.age + time - last.endedAt, fade };
        },
    };
}

/** How long the aim takes to come back to the pointer once a lock ends, in ticks. */
export const AIM_EASE_TICKS = 9;

/**
 * Where the player aims, as the pointer or the one locked on to, so that when the lock ends the aim
 * turns back to the pointer over a moment rather than at once. It turns around `center`, which is
 * the player, keeping clear of their feet. Call once per tick.
 */
export function createAimEase() {
    /** Where the aim was, from the player, when the lock ended. */
    let from: Vec2 | undefined;
    let ticks = 0;
    let wasLocked: Vec2 | undefined;
    return {
        update(center: Vec2, locked: Vec2 | undefined, pointer: Vec2): Vec2 {
            if (locked) {
                wasLocked = { ...locked };
                from = undefined;
                return locked;
            }
            if (wasLocked) {
                from = { x: wasLocked.x - center.x, y: wasLocked.y - center.y };
                ticks = 0;
                wasLocked = undefined;
            }
            if (!from) return pointer;
            ticks++;
            if (ticks >= AIM_EASE_TICKS) {
                from = undefined;
                return pointer;
            }
            // Quick at first, and gently onto the pointer.
            const part = 1 - (1 - ticks / AIM_EASE_TICKS) ** 2;
            const to = { x: pointer.x - center.x, y: pointer.y - center.y };
            const [fromAngle, toAngle] = [Math.atan2(from.y, from.x), Math.atan2(to.y, to.x)];
            const turn = Math.atan2(Math.sin(toAngle - fromAngle), Math.cos(toAngle - fromAngle));
            const angle = fromAngle + turn * part;
            const [fromLength, toLength] = [Math.hypot(from.x, from.y), Math.hypot(to.x, to.y)];
            const length = fromLength + (toLength - fromLength) * part;
            return {
                x: center.x + Math.cos(angle) * length,
                y: center.y + Math.sin(angle) * length,
            };
        },
    };
}
