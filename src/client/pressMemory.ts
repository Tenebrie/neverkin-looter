import type { SkillSlot } from '../sim/world.ts';
import type { SkillBinding } from './bindings.ts';

/** How many ticks a press is remembered, so pressing just before a skill can start still counts. */
export const MEMORY_TICKS = 18;

export interface SkillState {
    /** Whether the skill could be used, apart from another that is in use. */
    isReady: (slot: SkillSlot) => boolean;
    /** Whether a skill is in use, which others may have to wait for. */
    isBusy: boolean;
    /** Whether the binding's key is held. */
    isHeld: (binding: SkillBinding) => boolean;
}

/** Remembers which skills were asked for until they can be used. */
export function createPressMemory() {
    /** By when their keys were last pressed, the latest first. */
    let recent: { binding: SkillBinding; ticksLeft: number }[] = [];
    return {
        press(binding: SkillBinding): void {
            recent = [
                { binding, ticksLeft: MEMORY_TICKS },
                ...recent.filter((other) => other.binding !== binding),
            ];
        },
        /**
         * The skill slot wanted this tick, if any. Of several, the one pressed last that is ready, so a
         * held attack goes on by itself after another skill. The latest press waits for as long as the
         * skill in use takes. One that would have to cool down first is soon forgotten, or it would
         * go off long after anyone meant it to. Call once per tick.
         */
        next({ isReady, isBusy, isHeld }: SkillState): SkillSlot | undefined {
            const wanted = recent.find(
                ({ binding, ticksLeft }) =>
                    (ticksLeft > 0 || (!binding.once && isHeld(binding))) && isReady(binding.slot),
            );
            for (const [index, press] of recent.entries())
                if (index > 0 || !isBusy || !isReady(press.binding.slot)) press.ticksLeft--;
            return wanted?.binding.slot;
        },
        /** Call when a slot's skill has started, so that one press never starts it twice. */
        used(slot: SkillSlot): void {
            for (const press of recent) if (press.binding.slot === slot) press.ticksLeft = 0;
        },
        forget(): void {
            recent = [];
        },
    };
}
