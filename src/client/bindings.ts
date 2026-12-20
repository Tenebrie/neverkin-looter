import type { SkillSlot } from '../sim/world.ts';

/** A physical key, so it works on any keyboard layout, or a mouse button. */
export interface Binding {
    /** `KeyboardEvent.code`, or `Mouse` and the number of the button. */
    code: string;
    /** What players see. */
    label: string;
}

export interface SkillBinding extends Binding {
    /** Another key for the same, such as for a trackpad without a right click. */
    otherCode?: string;
    slot: SkillSlot;
    /** Holding it down doesn't use the skill again. */
    once?: boolean;
}

/** The skill bar. */
export const SLOTS: readonly SkillBinding[] = [
    { code: 'Mouse0', label: 'LMB', slot: 0 },
    { code: 'Mouse2', otherCode: 'KeyC', label: 'RMB', slot: 'secondary' },
    { code: 'KeyQ', label: 'Q', slot: 1 },
    { code: 'KeyE', label: 'E', slot: 2 },
    { code: 'KeyR', label: 'R', slot: 3 },
    { code: 'Digit1', label: '1', slot: 4 },
    { code: 'Digit2', label: '2', slot: 5 },
    { code: 'Digit3', label: '3', slot: 6 },
    { code: 'Digit4', label: '4', slot: 7 },
    { code: 'Space', label: 'Space', slot: 'dodge', once: true },
];

/** Returns to the town. */
export const RECALL: SkillBinding = { code: 'KeyT', label: 'T', slot: 'recall', once: true };
/** Uses the closest object. */
export const INTERACT: Binding = { code: 'KeyF', label: 'F' };
