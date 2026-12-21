import type { Actor } from '../sim/world.ts';
import { SLOTS } from './bindings.ts';

/** The skill buttons on the mouse. Pressing one on an opponent locks on to them while it is held. */
export const LOCK_ON_CODES: readonly string[] = SLOTS.flatMap(({ code }) =>
    code.startsWith('Mouse') ? [code] : [],
);

export interface LockOn {
    /**
     * Call once per frame, with whether a lock-on button is held, who the pointer is on, and everyone
     * as shown. Returns who is locked on to: the one the pointer was on when the button went down,
     * until it is released or they die.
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
    return {
        update(isHeld, pointedAt, actors) {
            if (isHeld && !wasHeld) lockedId = pointedAt?.id;
            if (!isHeld) lockedId = undefined;
            wasHeld = isHeld;
            const locked = actors.find(({ id }) => id === lockedId);
            // Not again until the next press, even if the pointer is on someone else by then.
            if (!locked || locked.health <= 0) lockedId = undefined;
            return lockedId === undefined ? undefined : locked;
        },
    };
}
