import type { SkillSlot } from '../sim/world.ts';
import type { SkillBinding } from './bindings.ts';

/** How many ticks a press is remembered, so pressing just before a skill can start still counts. */
export const MEMORY_TICKS = 18;

export interface SkillState {
    /** Whether the skill could be used, apart from another that is in use. */
    isReady: (slot: SkillSlot) => boolean;
    /** Whether a press of it waits until the skill in use has ended. */
    mustWait: (slot: SkillSlot) => boolean;
    /** Whether the binding's key is held. */
    isHeld: (binding: SkillBinding) => boolean;
}

interface Press {
    binding: SkillBinding;
    /** For how long it is still asked for. */
    ticksLeft: number;
    /** Not asked for until the skill in use has ended, and then as if it was just pressed. */
    isWaiting: boolean;
}

/** Remembers which skills were asked for until they can be used. */
export function createPressMemory() {
    /** By when their keys were last pressed, the latest first. */
    let recent: Press[] = [];
    return {
        press(binding: SkillBinding): void {
            const others = recent.filter((other) => other.binding !== binding);
            // Only the latest waits.
            for (const other of others) other.isWaiting = false;
            recent = [{ binding, ticksLeft: MEMORY_TICKS, isWaiting: false }, ...others];
        },
        /**
         * The skill slot wanted this tick, if any. Of several, the one pressed last that is ready, so a
         * held attack goes on by itself after another skill. The latest press waits for as long as the
         * skill in use takes. One that would have to cool down first is soon forgotten, or it would
         * go off long after anyone meant it to. Call once per tick.
         */
        next({ isReady, mustWait, isHeld }: SkillState): SkillSlot | undefined {
            const [latest] = recent;
            if (latest) {
                const { slot } = latest.binding;
                const isLater = isReady(slot) && mustWait(slot);
                if (latest.isWaiting && !isLater) latest.ticksLeft = MEMORY_TICKS;
                // Asked for until then as well, as the server may be done a little earlier.
                latest.isWaiting = isLater && (latest.isWaiting || latest.ticksLeft === 1);
            }
            const wanted = recent.find(
                ({ binding, ticksLeft }) =>
                    (ticksLeft > 0 || (!binding.once && isHeld(binding))) && isReady(binding.slot),
            );
            for (const press of recent) press.ticksLeft = Math.max(0, press.ticksLeft - 1);
            return wanted?.binding.slot;
        },
        /** Call when a slot's skill has started, so that one press never starts it twice. */
        used(slot: SkillSlot): void {
            for (const press of recent)
                if (press.binding.slot === slot) {
                    press.ticksLeft = 0;
                    press.isWaiting = false;
                }
        },
        forget(): void {
            recent = [];
        },
    };
}
