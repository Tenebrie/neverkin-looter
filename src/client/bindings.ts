/** A physical key, so it works on any keyboard layout, or a mouse button. */
export interface Binding {
    /** `KeyboardEvent.code`, or `Mouse` and the number of the button. */
    code: string;
    /** What players see. */
    label: string;
}

/** The skill bar. Each slot uses the skill at the same position in `ActorDef.skills`. */
export const SLOTS: readonly Binding[] = [
    { code: 'Mouse0', label: 'LMB' },
    { code: 'KeyQ', label: 'Q' },
    { code: 'KeyE', label: 'E' },
    { code: 'KeyR', label: 'R' },
    { code: 'Digit1', label: '1' },
    { code: 'Digit2', label: '2' },
    { code: 'Digit3', label: '3' },
    { code: 'Digit4', label: '4' },
];

/** Uses the closest object. */
export const INTERACT: Binding = { code: 'KeyF', label: 'F' };
/** Returns to the town. */
export const RECALL: Binding = { code: 'KeyT', label: 'T' };
