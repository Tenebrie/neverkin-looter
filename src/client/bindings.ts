import type { SkillSlot, Vec2 } from '../sim/world.ts';

/** A physical key, so it works on any keyboard layout, or a mouse button. */
export interface Binding {
    /** `KeyboardEvent.code`, or `Mouse` and the number of the button. */
    code: string;
    /** What players see. */
    label: string;
}

export interface SkillBinding extends Binding {
    /** More keys for the same, such as for a trackpad without a right click. */
    otherCodes?: readonly string[];
    slot: SkillSlot;
}

/** Many Macs are played with a trackpad, where C is easier than a right click. Only labels differ. */
export const isMac = /Mac/.test(navigator.userAgent);

/** Which way each key walks, by `KeyboardEvent.code`. */
export const MOVE_KEYS: Readonly<Record<string, Vec2>> = {
    KeyW: { x: 0, y: -1 },
    KeyA: { x: -1, y: 0 },
    KeyS: { x: 0, y: 1 },
    KeyD: { x: 1, y: 0 },
};

/** The skill bar. */
export const SLOTS: readonly SkillBinding[] = [
    { code: 'Mouse0', label: 'LMB', slot: 0 },
    {
        code: 'Mouse2',
        otherCodes: ['KeyC'],
        label: isMac ? 'C' : 'RMB',
        slot: 'secondary',
    },
    { code: 'KeyQ', label: 'Q', slot: 1 },
    { code: 'KeyE', label: 'E', slot: 2 },
    { code: 'KeyR', label: 'R', slot: 3 },
    { code: 'Digit1', label: '1', slot: 4 },
    { code: 'Space', label: 'Space', slot: 'dodge' },
];

/** Returns to the town. */
export const RECALL: SkillBinding = { code: 'KeyT', label: 'T', slot: 'recall' };
/** Uses the closest object, or picks up the closest item. */
export const INTERACT: Binding = { code: 'KeyF', label: 'F' };
/** Goes on to the next difficulty, where one is asked for. */
export const DIFFICULTY: Binding = { code: 'KeyX', label: 'X' };
/** Open and close the inventory. */
export const INVENTORY: readonly Binding[] = [
    { code: 'KeyI', label: 'I' },
    { code: 'KeyB', label: 'B' },
];
/** Opens and closes the list of skills. */
export const SKILLS: Binding = { code: 'KeyK', label: 'K' };
/** Turn what is held, while the inventory is open, by quarter turns clockwise. The wheel does too. */
export const TURN: readonly (Binding & { turns: number })[] = [
    { code: 'KeyQ', label: 'Q', turns: 3 },
    { code: 'KeyE', label: 'E', turns: 1 },
];
/**
 * Shows or hides the names of items on the ground, and shows them while the other is held. That one
 * also keeps a tooltip where it is, so that its keywords can be clicked.
 */
export const ITEM_NAMES: Binding = { code: 'KeyZ', label: 'Z' };
export const PEEK_ITEM_NAMES = {
    codes: ['AltLeft', 'AltRight'],
    label: isMac ? 'Option' : 'Alt',
    /** Where there is little room. */
    symbol: isMac ? '⌥' : 'Alt',
} as const;
/** Compares an item with what is worn, while it is held. */
export const COMPARE = { codes: ['ShiftLeft', 'ShiftRight'], label: 'Shift' } as const;
/**
 * With a click, sends an item across: to the shop or the locker that is open, to something worn that buys things, or to the ground. Command does
 * so too, as macOS makes a right click of one with Control.
 */
export const SEND = {
    isHeld: ({ ctrlKey, metaKey }: Pick<MouseEvent, 'ctrlKey' | 'metaKey'>) => ctrlKey || metaKey,
    label: isMac ? 'Cmd' : 'Ctrl',
} as const;
/** Goes between hits with and without the weight that is on trial, see `hitFeel.ts`. */
export const HIT_WEIGHT: Binding = { code: 'F2', label: 'F2' };
/** Shows what was heard lately, to vote on it. */
export const SOUND_VOTES: Binding = { code: 'F7', label: 'F7' };
/** Reports a problem, with a picture of the game. */
export const REPORT: Binding = { code: 'F8', label: 'F8' };
/** Shows where the pointer is on each monster, for debugging. */
export const HITBOXES: Binding = { code: 'F9', label: 'F9' };
