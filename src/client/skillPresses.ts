import type { SkillSlot } from '../sim/world.ts';

/** How many ticks a press is remembered while nothing keeps the player from it, such as just before it is ready. */
const MEMORY_TICKS = 18;
/**
 * How many ticks it also waits while a skill that is going on is all that keeps it, so that a tap in the middle
 * of a swing counts. Not for a cooldown or a resource, or it would happen when nobody expects it anymore.
 */
const PATIENCE_TICKS = 60;

interface Press {
    slot: SkillSlot;
    ticksLeft: number;
    patience: number;
}

/** Remembers which skills were asked for, for those that can't start right away. */
export function createSkillPresses() {
    /** The latest first. */
    let recent: Press[] = [];
    return {
        add(slot: SkillSlot): void {
            const press = { slot, ticksLeft: MEMORY_TICKS, patience: PATIENCE_TICKS };
            recent = [press, ...recent.filter((other) => other.slot !== slot)];
        },
        /**
         * The one pressed last of those that are ready and still remembered, or held. Call once per tick.
         * `isBusy` is whether another skill is going on.
         */
        take(
            isReady: (slot: SkillSlot) => boolean,
            isHeld: (slot: SkillSlot) => boolean,
            isBusy: boolean,
        ): SkillSlot | undefined {
            const wanted = recent.find(
                ({ slot, ticksLeft }) => (ticksLeft > 0 || isHeld(slot)) && isReady(slot),
            );
            for (const press of recent) {
                if (isBusy && press.patience > 0 && isReady(press.slot)) press.patience--;
                else press.ticksLeft--;
            }
            return wanted?.slot;
        },
        /** Call when it has started, so that one press never starts it twice. */
        used(slot: SkillSlot): void {
            for (const press of recent) if (press.slot === slot) press.ticksLeft = 0;
        },
        forget(): void {
            recent = [];
        },
    };
}
